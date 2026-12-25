-- Quản lý đơn: lịch sử đổi trạng thái và hàm đổi trạng thái duy nhất cho nhân viên/chủ tiệm.
-- Hàm tự kiểm vai trò người làm, cặp trạng thái hợp lệ, khóa orders rồi variants theo id
-- giống expire_orders, sửa tồn và ghi stock_moves + order_events trong cùng một giao dịch.
--
-- Quy tắc tồn (stock = còn bán được, reserved = đang giữ; tổng stock_moves của biến thể = stock):
-- - Hàng rời tiệm (-> dang_giao, hoặc dang_dong_goi -> hoan_tat tại tiệm): reserved giảm,
--   stock giữ nguyên, không ghi stock_moves.
-- - Hủy trước khi giao: stock tăng, reserved giảm, ghi huy_don.
-- - Hủy từ dang_giao (khách không nhận, hàng đã về tiệm): stock tăng, reserved giữ nguyên, ghi huy_don.
-- - can_xu_ly: tổng stock_moves của đơn âm là còn giữ hàng, bằng 0 là đã trả về kho lúc hết hạn.
--   Đã trả -> da_xac_nhan: giữ hàng lại (stock giảm, reserved tăng, ghi dat_hang); thiếu tồn thì từ chối.
--   Đã trả -> da_huy: không cộng tồn lần nữa.

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete restrict,
  from_status public.order_status not null,
  to_status public.order_status not null,
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_status <> to_status)
);

create index order_events_order_id_created_idx
  on public.order_events (order_id, created_at desc, id desc);

alter table public.order_events enable row level security;

revoke all on table public.order_events from public, anon, authenticated;
grant select, insert on table public.order_events to service_role;
grant usage, select on sequence public.order_events_id_seq to service_role;

create or replace function public.change_order_status(
  p_order_id uuid,
  p_from public.order_status,
  p_to public.order_status,
  p_note text,
  p_staff uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_note text;
  v_now timestamptz := now();
  v_moves_total bigint;
  v_item record;
begin
  if p_order_id is null then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  if p_from is null or p_to is null then
    raise exception 'Trạng thái đơn không hợp lệ' using errcode = '22023';
  end if;

  if p_staff is null or not exists (
    select 1
    from public.profiles pr
    where pr.id = p_staff
      and pr.role in ('nhan_vien', 'chu_tiem')
  ) then
    raise exception 'Người thực hiện không có quyền quản trị' using errcode = '42501';
  end if;

  v_note := nullif(trim(coalesce(p_note, '')), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Lý do tối đa 500 ký tự' using errcode = '22023';
  end if;

  if (p_to = 'da_huy' or p_from = 'can_xu_ly') and v_note is null then
    raise exception 'Cần ghi lý do hủy đơn hoặc xử lý đơn' using errcode = '22023';
  end if;

  -- Khóa đơn trước, giống expire_orders. Đơn đã bị người khác đổi thì dừng ngay.
  select * into v_order
  from public.orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'Không tìm thấy đơn hàng' using errcode = 'P0002';
  end if;

  if v_order.status is distinct from p_from then
    raise exception 'Đơn vừa được người khác đổi' using errcode = 'P0001';
  end if;

  -- Database tự kiểm bảng cặp hợp lệ, không tin code web.
  if not (
    (p_from = 'da_xac_nhan' and p_to = 'dang_dong_goi')
    or (
      p_from = 'dang_dong_goi'
      and p_to = 'dang_giao'
      and v_order.delivery is distinct from 'tai_tiem'
    )
    or (
      p_from = 'dang_dong_goi'
      and p_to = 'hoan_tat'
      and v_order.delivery = 'tai_tiem'
    )
    or (p_from = 'dang_giao' and p_to = 'hoan_tat')
    or (
      p_to = 'da_huy'
      and p_from in (
        'cho_thanh_toan',
        'da_xac_nhan',
        'dang_dong_goi',
        'dang_giao',
        'can_xu_ly'
      )
    )
    or (p_from = 'can_xu_ly' and p_to = 'da_xac_nhan')
  ) then
    raise exception 'Không thể chuyển đơn từ % sang %', p_from, p_to
      using errcode = 'P0001';
  end if;

  -- Khóa toàn bộ biến thể của đơn một lượt, theo thứ tự id như expire_orders.
  perform v.id
  from public.variants v
  where v.id in (
    select distinct oi.variant_id
    from public.order_items oi
    where oi.order_id = p_order_id
  )
  order by v.id
  for update;

  -- Phân loại đơn can_xu_ly: tổng stock_moves âm là còn giữ hàng, bằng 0 là đã trả hàng về kho lúc hết hạn.
  select coalesce(sum(sm.quantity), 0)::bigint
  into v_moves_total
  from public.stock_moves sm
  where sm.order_id = p_order_id;

  if v_moves_total > 0 then
    raise exception 'Dữ liệu tồn của đơn không hợp lệ' using errcode = 'P0001';
  end if;

  -- Hàng rời tiệm: trừ đang giữ, giữ nguyên tồn và không ghi stock_moves.
  if p_to = 'dang_giao'
     or (p_from = 'dang_dong_goi' and p_to = 'hoan_tat') then
    for v_item in
      select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = p_order_id
      group by oi.variant_id
      order by oi.variant_id
    loop
      update public.variants
      set reserved = reserved - v_item.quantity
      where id = v_item.variant_id;
    end loop;

  -- Hủy trước khi giao, hoặc hủy đơn can_xu_ly còn giữ hàng: trả hàng đang giữ về kho.
  elsif p_to = 'da_huy'
        and (
          p_from in ('cho_thanh_toan', 'da_xac_nhan', 'dang_dong_goi')
          or (p_from = 'can_xu_ly' and v_moves_total < 0)
        ) then
    for v_item in
      select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = p_order_id
      group by oi.variant_id
      order by oi.variant_id
    loop
      update public.variants
      set
        stock = stock + v_item.quantity,
        reserved = reserved - v_item.quantity
      where id = v_item.variant_id;

      insert into public.stock_moves (
        variant_id,
        order_id,
        quantity,
        reason,
        note,
        created_by,
        created_at
      )
      values (
        v_item.variant_id,
        p_order_id,
        v_item.quantity,
        'huy_don',
        v_note,
        p_staff,
        v_now
      );
    end loop;

  -- Hủy từ dang_giao: hàng đã rời tiệm (reserved đã giảm lúc giao), khách không nhận và hàng đã về lại tiệm.
  elsif p_from = 'dang_giao' and p_to = 'da_huy' then
    for v_item in
      select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = p_order_id
      group by oi.variant_id
      order by oi.variant_id
    loop
      update public.variants
      set stock = stock + v_item.quantity
      where id = v_item.variant_id;

      insert into public.stock_moves (
        variant_id,
        order_id,
        quantity,
        reason,
        note,
        created_by,
        created_at
      )
      values (
        v_item.variant_id,
        p_order_id,
        v_item.quantity,
        'huy_don',
        v_note,
        p_staff,
        v_now
      );
    end loop;

  -- Hủy đơn can_xu_ly đã trả hàng về kho lúc hết hạn: không cộng tồn lần nữa.
  elsif p_from = 'can_xu_ly' and p_to = 'da_huy' then
    null;

  -- Đơn can_xu_ly đã trả hàng về kho được xác nhận lại: giữ hàng lại, thiếu tồn thì từ chối.
  elsif p_from = 'can_xu_ly' and p_to = 'da_xac_nhan' and v_moves_total = 0 then
    for v_item in
      select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = p_order_id
      group by oi.variant_id
      order by oi.variant_id
    loop
      update public.variants
      set
        stock = stock - v_item.quantity,
        reserved = reserved + v_item.quantity
      where id = v_item.variant_id
        and stock >= v_item.quantity;

      if not found then
        raise exception 'Không đủ tồn kho để giữ hàng lại cho đơn' using errcode = 'P0001';
      end if;

      insert into public.stock_moves (
        variant_id,
        order_id,
        quantity,
        reason,
        note,
        created_by,
        created_at
      )
      values (
        v_item.variant_id,
        p_order_id,
        -(v_item.quantity),
        'dat_hang',
        v_note,
        p_staff,
        v_now
      );
    end loop;
  end if;

  -- Các cặp còn lại (da_xac_nhan -> dang_dong_goi, dang_giao -> hoan_tat, can_xu_ly còn giữ hàng -> da_xac_nhan)
  -- không đổi tồn, chỉ đổi trạng thái và ghi lịch sử.

  update public.orders
  set status = p_to
  where id = p_order_id
    and status = p_from;

  if not found then
    raise exception 'Đơn vừa được người khác đổi' using errcode = 'P0001';
  end if;

  insert into public.order_events (
    order_id,
    from_status,
    to_status,
    note,
    created_by,
    created_at
  )
  values (
    p_order_id,
    p_from,
    p_to,
    v_note,
    p_staff,
    v_now
  );

  return jsonb_build_object(
    'order_id', p_order_id,
    'from_status', p_from,
    'to_status', p_to,
    'note', v_note,
    'created_at', v_now
  );
end;
$$;

revoke all on function public.change_order_status(uuid, public.order_status, public.order_status, text, uuid)
  from public, anon, authenticated;
grant execute on function public.change_order_status(uuid, public.order_status, public.order_status, text, uuid)
  to service_role;
