-- Cỡ giao hàng để tính phí. Mặc định cồng kềnh: chưa khai cỡ thì tiệm báo phí riêng, không tính nhầm phí rẻ.
alter table public.products
  add column ship_size text not null default 'cong_kenh'
    check (ship_size in ('nho', 'vua', 'lon', 'cong_kenh'));

update public.products
set ship_size = case specs->>'Cỡ giao hàng'
  when 'Nhỏ' then 'nho'
  when 'Vừa' then 'vua'
  when 'Lớn' then 'lon'
  else 'cong_kenh'
end
where is_sample;

-- Thông tin nhận hàng. total của đơn đã gồm phí giao.
alter table public.orders
  add column recipient_name text,
  add column recipient_phone text,
  add column delivery text check (delivery in ('tai_tiem', 'hcm', 'tinh_khac')),
  add column address text,
  add column note text,
  add column shipping_fee integer not null default 0 check (shipping_fee >= 0),
  add constraint orders_address_check
    check (delivery is null or delivery = 'tai_tiem' or address is not null);

-- Đặt hàng từ web: tạo đơn, ghi người nhận và phí giao trong cùng một giao dịch.
-- Lỗi ở bước nào thì cả đơn lẫn phần trừ tồn đều được hoàn lại.
create function public.place_order(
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
    total = v_total
  where id = v_id;

  return v_order || jsonb_build_object('total', v_total);
end;
$$;

revoke all on function public.place_order(text, text, jsonb, jsonb, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.place_order(text, text, jsonb, jsonb, integer, integer, boolean)
  to service_role;
