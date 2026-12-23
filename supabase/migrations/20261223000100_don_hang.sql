-- Đổi cách hiểu tồn kho: stock là tồn khả dụng, reserved là đang giữ cho đơn.
alter table public.variants drop constraint variants_check;
alter table public.variants
  add constraint variants_reserved_check check (reserved >= 0);

-- Phương thức thanh toán, trạng thái đơn và lý do đổi tồn kho
create type public.payment_method as enum ('chuyen_khoan', 'cod');

create type public.order_status as enum (
  'cho_thanh_toan',
  'da_xac_nhan',
  'dang_dong_goi',
  'dang_giao',
  'hoan_tat',
  'het_han',
  'da_huy',
  'doi_tra',
  'can_xu_ly'
);

create type public.stock_move_reason as enum (
  'dat_hang',
  'het_han',
  'huy_don',
  'nhap_hang',
  'kiem_kho'
);

-- Đơn, món trong đơn và biến động tồn kho
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  idempotency_key text not null unique,
  payment_method public.payment_method not null,
  status public.order_status not null,
  total integer not null check (total >= 0),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  variant_id uuid not null references public.variants (id) on delete restrict,
  product_name text not null,
  variant_name text not null,
  sku text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total integer not null check (line_total >= 0),
  check (line_total = unit_price * quantity)
);

create table public.stock_moves (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.variants (id) on delete restrict,
  order_id uuid references public.orders (id) on delete restrict,
  quantity integer not null check (quantity <> 0),
  reason public.stock_move_reason not null,
  note text,
  created_at timestamptz not null default now()
);

create index orders_created_at_idx on public.orders (created_at);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_variant_id_idx on public.order_items (variant_id);
create index stock_moves_variant_id_idx on public.stock_moves (variant_id);
create index stock_moves_order_id_idx on public.stock_moves (order_id);

-- Bật RLS cho cả 3 bảng mới; khách không đọc hay ghi trực tiếp được
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stock_moves enable row level security;

revoke all on table public.orders, public.order_items, public.stock_moves
  from anon, authenticated;

grant select, insert, update, delete
  on table public.orders, public.order_items, public.stock_moves
  to service_role;

grant usage, select on sequence public.stock_moves_id_seq to service_role;

-- Tạo đơn: khóa tồn theo thứ tự variant_id, tính tiền từ database, giữ hàng 15 phút cho chuyển khoản
create or replace function public.create_order(
  p_idempotency_key text,
  p_payment_method text,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.orders%rowtype;
  v_order public.orders%rowtype;
  v_item record;
  v_info record;
  v_total bigint := 0;
  v_now timestamptz := now();
  v_status public.order_status;
  v_expires_at timestamptz;
  v_code text;
begin
  if p_idempotency_key is null
     or char_length(p_idempotency_key) not between 1 and 128 then
    raise exception 'Mã chống gửi trùng không hợp lệ' using errcode = '22023';
  end if;

  if p_payment_method is null
     or p_payment_method not in ('chuyen_khoan', 'cod') then
    raise exception 'Phương thức thanh toán không hợp lệ' using errcode = '22023';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'Đơn hàng phải có ít nhất một món' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as e
    where jsonb_typeof(e) <> 'object'
       or (e->>'variantId') is null
       or (e->>'variantId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or (e->>'quantity') is null
       or (e->>'quantity') !~ '^[1-9][0-9]{0,5}$'
  ) then
    raise exception 'Món hàng không hợp lệ' using errcode = '22023';
  end if;

  -- Khóa theo mã chống gửi trùng để gửi lại chỉ trả về đơn cũ
  perform pg_advisory_xact_lock(
    hashtextextended('create_order:' || p_idempotency_key, 0)
  );

  select * into v_existing
  from public.orders
  where idempotency_key = p_idempotency_key;

  if found then
    return jsonb_build_object(
      'id', v_existing.id,
      'code', v_existing.code,
      'status', v_existing.status,
      'payment_method', v_existing.payment_method,
      'total', v_existing.total,
      'expires_at', v_existing.expires_at,
      'created_at', v_existing.created_at,
      'idempotent', true
    );
  end if;

  -- Lượt 1: khóa từng biến thể theo thứ tự id, kiểm hàng và tính tiền từ giá trong database
  for v_item in
    select
      (e->>'variantId')::uuid as variant_id,
      sum((e->>'quantity')::integer) as quantity
    from jsonb_array_elements(p_items) as e
    group by (e->>'variantId')::uuid
    order by 1
  loop
    select
      v.id,
      v.name as variant_name,
      v.sku,
      v.price,
      v.stock,
      v.is_active,
      p.name as product_name,
      p.status as product_status
    into v_info
    from public.variants v
    join public.products p on p.id = v.product_id
    where v.id = v_item.variant_id
    for update of v;

    if not found then
      raise exception 'Không tìm thấy biến thể' using errcode = 'P0002';
    end if;

    if not v_info.is_active or v_info.product_status <> 'published' then
      raise exception 'Sản phẩm không còn bán' using errcode = 'P0001';
    end if;

    if v_info.stock < v_item.quantity then
      raise exception 'Không đủ tồn kho' using errcode = 'P0001';
    end if;

    v_total := v_total + v_info.price::bigint * v_item.quantity;

    if v_total > 2147483647 then
      raise exception 'Tổng tiền vượt giới hạn' using errcode = '22003';
    end if;
  end loop;

  if p_payment_method = 'chuyen_khoan' then
    v_status := 'cho_thanh_toan';
    v_expires_at := v_now + interval '15 minutes';
  else
    v_status := 'da_xac_nhan';
    v_expires_at := null;
  end if;

  v_code := 'BS-'
    || to_char(v_now at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD')
    || '-'
    || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.orders (
    code,
    idempotency_key,
    payment_method,
    status,
    total,
    expires_at,
    created_at
  )
  values (
    v_code,
    p_idempotency_key,
    p_payment_method::public.payment_method,
    v_status,
    v_total::integer,
    v_expires_at,
    v_now
  )
  returning * into v_order;

  -- Lượt 2: trừ tồn khả dụng, tăng đang giữ, chép tên và giá vào đơn, ghi stock_moves
  for v_item in
    select
      (e->>'variantId')::uuid as variant_id,
      sum((e->>'quantity')::integer) as quantity
    from jsonb_array_elements(p_items) as e
    group by (e->>'variantId')::uuid
    order by 1
  loop
    select
      v.id,
      v.name as variant_name,
      v.sku,
      v.price,
      p.name as product_name
    into v_info
    from public.variants v
    join public.products p on p.id = v.product_id
    where v.id = v_item.variant_id;

    update public.variants
    set
      stock = stock - v_item.quantity::integer,
      reserved = reserved + v_item.quantity::integer
    where id = v_info.id;

    insert into public.order_items (
      order_id,
      variant_id,
      product_name,
      variant_name,
      sku,
      unit_price,
      quantity,
      line_total
    )
    values (
      v_order.id,
      v_info.id,
      v_info.product_name,
      v_info.variant_name,
      v_info.sku,
      v_info.price,
      v_item.quantity::integer,
      v_info.price * v_item.quantity::integer
    );

    insert into public.stock_moves (variant_id, order_id, quantity, reason, note)
    values (
      v_info.id,
      v_order.id,
      -(v_item.quantity::integer),
      'dat_hang',
      'Giữ hàng khi tạo đơn'
    );
  end loop;

  return jsonb_build_object(
    'id', v_order.id,
    'code', v_order.code,
    'status', v_order.status,
    'payment_method', v_order.payment_method,
    'total', v_order.total,
    'expires_at', v_order.expires_at,
    'created_at', v_order.created_at,
    'idempotent', false
  );
end;
$$;

revoke all on function public.create_order(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_order(text, text, jsonb)
  to service_role;
