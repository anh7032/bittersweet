-- Thanh toán chuyển khoản payOS: mã đơn dạng số, link thanh toán, sổ nhận tiền
-- và hai hàm chỉ service_role gọi (mark_paid, switch_order_to_cod).
--
-- mark_paid khóa orders trước giống expire_orders và change_order_status; hàm không
-- sửa tồn kho nên không cần khóa variants. Ghi payments, đổi trạng thái và ghi
-- order_events trong cùng một giao dịch. payments.reference duy nhất nên webhook
-- gửi lại hay tới muộn đều chỉ ghi một lần.
-- Không lưu tên hay số tài khoản người chuyển tiền; paid_at lưu UTC.

-- Mã đơn dạng số cho payOS, bắt đầu từ 100000 để không trùng dữ liệu mẫu 123.
create sequence public.order_payment_code_seq as bigint start with 100000;

alter table public.orders
  add column payment_code bigint not null default nextval('public.order_payment_code_seq'),
  add column payment_link_id text,
  add column checkout_url text,
  add column qr_code text;

alter sequence public.order_payment_code_seq owned by public.orders.payment_code;
alter table public.orders
  add constraint orders_payment_code_key unique (payment_code);

revoke all on sequence public.order_payment_code_seq
  from public, anon, authenticated;
grant usage, select on sequence public.order_payment_code_seq to service_role;

-- Mỗi lần nhận tiền là một dòng; reference (mã giao dịch payOS) là duy nhất.
create table public.payments (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete restrict,
  reference text not null unique check (char_length(btrim(reference)) > 0),
  amount integer not null check (amount >= 0),
  paid_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index payments_order_id_paid_at_idx
  on public.payments (order_id, paid_at, id);

alter table public.payments enable row level security;

revoke all on table public.payments
  from public, anon, authenticated, service_role;
grant select, insert, delete on table public.payments to service_role;
revoke all on sequence public.payments_id_seq from public, anon, authenticated;
grant usage, select on sequence public.payments_id_seq to service_role;

-- Việc do hệ thống làm (webhook, đổi sang COD) có created_by null nhưng không
-- phải tài khoản bị xóa; trang quản trị dựa vào cột này để hiện "Hệ thống".
alter table public.order_events
  add column is_system boolean not null default false;

create or replace function public.mark_paid(
  p_order_id uuid,
  p_reference text,
  p_amount integer,
  p_paid_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_reference text;
  v_now timestamptz := now();
  v_from public.order_status;
  v_to public.order_status;
  v_note text;
  v_payment_id bigint;
begin
  if p_order_id is null then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  v_reference := btrim(coalesce(p_reference, ''));
  if v_reference = '' or char_length(v_reference) > 200 then
    raise exception 'Mã giao dịch không hợp lệ' using errcode = '22023';
  end if;

  if p_amount is null or p_amount < 0 then
    raise exception 'Số tiền thanh toán không hợp lệ' using errcode = '22023';
  end if;

  if p_paid_at is null then
    raise exception 'Thời điểm thanh toán không hợp lệ' using errcode = '22023';
  end if;

  -- Khóa đơn trước, cùng thứ tự expire_orders và change_order_status.
  select * into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  -- Mã giao dịch đã có: không làm gì thêm, kể cả đơn đã được xử lý.
  if exists (
    select 1
    from public.payments p
    where p.reference = v_reference
  ) then
    return jsonb_build_object(
      'duplicate', true,
      'order_id', p_order_id,
      'from_status', v_order.status,
      'to_status', v_order.status,
      'amount', p_amount,
      'paid_at', p_paid_at
    );
  end if;

  -- Hai giao dịch khác đơn dùng cùng reference chạy cùng lúc: bên sau không ghi.
  insert into public.payments (order_id, reference, amount, paid_at, created_at)
  values (p_order_id, v_reference, p_amount, p_paid_at, v_now)
  on conflict (reference) do nothing
  returning id into v_payment_id;

  if v_payment_id is null then
    return jsonb_build_object(
      'duplicate', true,
      'order_id', p_order_id,
      'from_status', v_order.status,
      'to_status', v_order.status,
      'amount', p_amount,
      'paid_at', p_paid_at
    );
  end if;

  v_from := v_order.status;
  v_to := v_from;

  -- Đơn COD chỉ ghi nhận tiền, không đổi trạng thái hay tồn kho.
  if v_order.payment_method = 'chuyen_khoan' then
    if v_order.status = 'cho_thanh_toan' then
      if p_amount = v_order.total then
        -- Đúng tiền thì xác nhận kể cả khi quá 15 phút mà expire_orders chưa chạy.
        v_to := 'da_xac_nhan';
        v_note := 'Đã nhận thanh toán chuyển khoản';
      else
        -- Sai tiền: hàng vẫn giữ, chuyển cho nhân viên xử lý.
        v_to := 'can_xu_ly';
        v_note := 'Nhận chuyển khoản sai số tiền';
      end if;
    elsif v_order.status in ('het_han', 'da_huy') then
      -- Hết hạn hoặc đã hủy: không tự giữ hàng lại, chuyển cho nhân viên xử lý.
      v_to := 'can_xu_ly';
      v_note := 'Nhận chuyển khoản sau khi đơn đã hết hạn hoặc đã hủy';
    end if;
  end if;

  if v_to <> v_from then
    update public.orders
    set status = v_to
    where id = p_order_id
      and status = v_from;

    if not found then
      raise exception 'Đơn vừa được người khác đổi' using errcode = 'P0001';
    end if;

    insert into public.order_events (
      order_id,
      from_status,
      to_status,
      note,
      created_by,
      is_system,
      created_at
    )
    values (
      p_order_id,
      v_from,
      v_to,
      v_note,
      null,
      true,
      v_now
    );
  end if;

  return jsonb_build_object(
    'duplicate', false,
    'order_id', p_order_id,
    'from_status', v_from,
    'to_status', v_to,
    'amount', p_amount,
    'paid_at', p_paid_at
  );
end;
$$;

revoke all on function public.mark_paid(uuid, text, integer, timestamptz)
  from public, anon, authenticated;
grant execute on function public.mark_paid(uuid, text, integer, timestamptz)
  to service_role;

-- Khách chọn trả tiền khi nhận hàng: chỉ đổi đơn chuyển khoản đang chờ và chưa
-- quá hạn; hàng vẫn được giữ như trước nên không đổi tồn kho.
create or replace function public.switch_order_to_cod(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_now timestamptz := now();
begin
  if p_order_id is null then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  if (
    v_order.payment_method <> 'chuyen_khoan'
    or v_order.status <> 'cho_thanh_toan'
  ) then
    raise exception 'Chỉ đổi sang COD được cho đơn chuyển khoản đang chờ thanh toán'
      using errcode = 'P0001';
  end if;

  if v_order.expires_at is null or v_order.expires_at <= v_now then
    raise exception 'Đơn đã quá hạn giữ hàng' using errcode = 'P0001';
  end if;

  update public.orders
  set
    payment_method = 'cod',
    status = 'da_xac_nhan',
    expires_at = null
  where id = p_order_id
    and status = 'cho_thanh_toan';

  if not found then
    raise exception 'Đơn vừa được người khác đổi' using errcode = 'P0001';
  end if;

  insert into public.order_events (
    order_id,
    from_status,
    to_status,
    note,
    created_by,
    is_system,
    created_at
  )
  values (
    p_order_id,
    'cho_thanh_toan',
    'da_xac_nhan',
    'Chuyển sang thanh toán khi nhận hàng (COD)',
    null,
    true,
    v_now
  );

  return jsonb_build_object(
    'order_id', p_order_id,
    'from_status', 'cho_thanh_toan',
    'to_status', 'da_xac_nhan',
    'payment_method', 'cod',
    'created_at', v_now
  );
end;
$$;

revoke all on function public.switch_order_to_cod(uuid)
  from public, anon, authenticated;
grant execute on function public.switch_order_to_cod(uuid)
  to service_role;
