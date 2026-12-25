-- Đơn đặt lúc đã đăng nhập thì gắn với tài khoản. Xóa tài khoản thì đơn vẫn còn cho sổ sách.
alter table public.orders
  add column user_id uuid references auth.users (id) on delete set null;

create index orders_user_id_idx on public.orders (user_id, created_at desc)
  where user_id is not null;

-- Khách chỉ đọc được đơn của chính mình, database chặn chứ không dựa vào code web.
grant select on table public.orders, public.order_items to authenticated;

create policy "Khách chỉ đọc đơn của mình"
  on public.orders for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Khách chỉ đọc món trong đơn của mình"
  on public.order_items for select
  to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and o.user_id = (select auth.uid())
  ));

-- Thông tin điền sẵn khi đặt hàng. Chỉ mở quyền sửa ba cột này, không có role.
alter table public.profiles
  add column full_name text check (char_length(full_name) <= 100),
  add column phone text check (phone ~ '^0[0-9]{9,10}$'),
  add column address text check (char_length(address) <= 300);

grant update (full_name, phone, address) on table public.profiles to authenticated;

create policy "Người dùng chỉ sửa hồ sơ của mình"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Như bản cũ, thêm user_id do server gửi.
create or replace function public.place_order(
  p_idempotency_key text,
  p_payment_method text,
  p_items jsonb,
  p_recipient jsonb,
  p_shipping_fee integer,
  p_expected_total integer,
  p_allow_sample boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order jsonb;
  v_id uuid;
  v_total bigint;
begin
  v_order := public.create_order(p_idempotency_key, p_payment_method, p_items);
  if (v_order->>'idempotent')::boolean then
    return v_order;
  end if;

  v_id := (v_order->>'id')::uuid;
  v_total := (v_order->>'total')::bigint + p_shipping_fee;

  if v_total is distinct from p_expected_total::bigint then
    raise exception 'Tổng tiền đã đổi' using errcode = 'P0001';
  end if;

  if not coalesce(p_allow_sample, false) and exists (
    select 1
    from public.order_items i
    join public.variants v on v.id = i.variant_id
    join public.products p on p.id = v.product_id
    where i.order_id = v_id and p.is_sample
  ) then
    raise exception 'Hàng mẫu chưa bán' using errcode = 'P0001';
  end if;

  if coalesce(trim(p_recipient->>'name'), '') = ''
     or coalesce(trim(p_recipient->>'phone'), '') = ''
     or p_recipient->>'delivery' is null then
    raise exception 'Thiếu thông tin người nhận' using errcode = '22023';
  end if;

  update public.orders
  set
    recipient_name = p_recipient->>'name',
    recipient_phone = p_recipient->>'phone',
    delivery = p_recipient->>'delivery',
    address = p_recipient->>'address',
    note = p_recipient->>'note',
    shipping_fee = p_shipping_fee,
    total = v_total,
    user_id = (p_recipient->>'user_id')::uuid
  where id = v_id;

  return v_order || jsonb_build_object('total', v_total);
end;
$$;
