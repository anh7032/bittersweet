-- Dùng thử: đơn toàn hàng mẫu được đánh dấu là đơn thử, tự xóa sau 7 ngày và trả hàng về kho.

alter table public.orders add column is_demo boolean not null default false;

create index orders_demo_created_at_idx on public.orders (created_at) where is_demo;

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
  v_has_sample boolean;
  v_all_sample boolean;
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

  select bool_or(p.is_sample), bool_and(p.is_sample)
  into v_has_sample, v_all_sample
  from public.order_items i
  join public.variants v on v.id = i.variant_id
  join public.products p on p.id = v.product_id
  where i.order_id = v_id;

  if v_has_sample and not coalesce(p_allow_sample, false) then
    raise exception 'Hàng mẫu chưa bán' using errcode = 'P0001';
  end if;

  -- Đơn thử bị xóa sau 7 ngày, nên không được chứa món bán thật.
  if v_has_sample and not v_all_sample then
    raise exception 'Hàng mẫu phải đặt riêng' using errcode = 'P0001';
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
    user_id = (p_recipient->>'user_id')::uuid,
    is_demo = v_all_sample
  where id = v_id;

  return v_order || jsonb_build_object('total', v_total);
end;
$$;

-- Chạy bằng pg_cron. Đơn đã có tiền chuyển vào thì không bao giờ xóa.
-- Đơn có yêu cầu đổi trả hoặc phiếu kiểm thì giữ lại vì còn ảnh trong kho, chỉ xóa thông tin người nhận.
-- Thứ tự khóa giống expire_orders: orders trước, rồi variants theo id.
create function public.delete_demo_orders(p_limit integer default 500)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_limit is null or p_limit not between 1 and 1000 then
    raise exception 'Số đơn tối đa mỗi lần không hợp lệ' using errcode = '22023';
  end if;

  update public.orders o
  set
    recipient_name = 'Đã xóa',
    recipient_phone = 'Đã xóa',
    recipient_email = null,
    address = 'Đã xóa',
    note = null
  where o.is_demo
    and o.created_at < now() - interval '7 days'
    and o.recipient_phone is distinct from 'Đã xóa'
    and not exists (select 1 from public.payments p where p.order_id = o.id)
    and (
      exists (select 1 from public.return_requests r where r.order_id = o.id)
      or exists (
        select 1
        from public.inspections n
        join public.order_items i on i.id = n.order_item_id
        where i.order_id = o.id
      )
    );

  select coalesce(array_agg(t.id), array[]::uuid[])
  into v_ids
  from (
    select o.id
    from public.orders o
    where o.is_demo
      and o.created_at < now() - interval '7 days'
      and not exists (select 1 from public.payments p where p.order_id = o.id)
      and not exists (select 1 from public.return_requests r where r.order_id = o.id)
      and not exists (
        select 1
        from public.inspections n
        join public.order_items i on i.id = n.order_item_id
        where i.order_id = o.id
      )
    order by o.created_at, o.id
    limit p_limit
    for update of o skip locked
  ) t;

  if cardinality(v_ids) = 0 then
    return 0;
  end if;

  perform v.id
  from public.variants v
  where v.id in (
    select i.variant_id from public.order_items i where i.order_id = any (v_ids)
  )
  order by v.id
  for update;

  -- Tổng stock_moves của đơn là số hàng đơn đang lấy khỏi kho: âm thì trả lại, 0 là đã trả rồi.
  update public.variants v
  set stock = v.stock - m.quantity
  from (
    select sm.variant_id, sum(sm.quantity)::integer as quantity
    from public.stock_moves sm
    where sm.order_id = any (v_ids)
    group by sm.variant_id
  ) m
  where v.id = m.variant_id and m.quantity <> 0;

  -- Chỉ đơn chưa rời tiệm mới còn nằm trong số đang giữ, giống change_order_status.
  update public.variants v
  set reserved = v.reserved - h.quantity
  from (
    select i.variant_id, sum(i.quantity)::integer as quantity
    from public.order_items i
    join public.orders o on o.id = i.order_id
    where o.id = any (v_ids)
      and (
        o.status in ('cho_thanh_toan', 'da_xac_nhan', 'dang_dong_goi')
        or (
          o.status = 'can_xu_ly'
          and (
            select sum(sm.quantity) from public.stock_moves sm where sm.order_id = o.id
          ) < 0
        )
      )
    group by i.variant_id
  ) h
  where v.id = h.variant_id;

  delete from public.stock_moves where order_id = any (v_ids);
  delete from public.order_events where order_id = any (v_ids);
  delete from public.order_items where order_id = any (v_ids);
  delete from public.orders where id = any (v_ids);

  return cardinality(v_ids);
end;
$$;

revoke all on function public.delete_demo_orders(integer) from public, anon, authenticated;
grant execute on function public.delete_demo_orders(integer) to service_role;

-- cron.schedule cùng tên thì ghi đè lịch cũ, không tạo job trùng.
select cron.schedule('delete-demo-orders', '15 * * * *', 'select public.delete_demo_orders()');
