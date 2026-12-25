-- Hết hạn giữ hàng: đơn chuyển khoản quá hạn thì chuyển het_han, trả hàng về kho và ghi stock_moves.
-- Cả việc đổi trạng thái, trả tồn và ghi biến động nằm trong một giao dịch của hàm.
--
-- Thứ tự khóa: orders trước (for update skip locked), rồi variants theo thứ tự id.
-- Webhook thanh toán (T31) phải khóa đúng thứ tự này để không deadlock và không trả tồn hai lần.
-- Đơn COD không bao giờ hết hạn, kể cả khi expires_at có giá trị.
--
-- pg_cron chạy mỗi phút, mỗi lần tối đa 100 đơn (p_limit trong khoảng 1..1000).
-- Webhook thấy đơn đã het_han thì không mở lại, xử lý tiền muộn thành can_xu_ly.

create or replace function public.expire_orders(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_order_ids uuid[];
  v_order_id uuid;
  v_item record;
  v_expired integer := 0;
begin
  if p_limit is null or p_limit not between 1 and 1000 then
    raise exception 'Số đơn tối đa mỗi lần không hợp lệ' using errcode = '22023';
  end if;

  -- Khóa các đơn quá hạn theo thứ tự expires_at, id; bỏ qua đơn giao dịch khác đang giữ khóa.
  select coalesce(array_agg(t.id order by t.expires_at, t.id), array[]::uuid[])
  into v_order_ids
  from (
    select o.id, o.expires_at
    from public.orders o
    where o.payment_method = 'chuyen_khoan'
      and o.status = 'cho_thanh_toan'
      and o.expires_at is not null
      and o.expires_at <= v_now
    order by o.expires_at, o.id
    limit p_limit
    for update skip locked
  ) t;

  if cardinality(v_order_ids) = 0 then
    return jsonb_build_object(
      'expired', 0,
      'order_ids', '[]'::jsonb
    );
  end if;

  -- Khóa toàn bộ biến thể liên quan một lượt, theo thứ tự id.
  perform v.id
  from public.variants v
  where v.id in (
    select distinct oi.variant_id
    from public.order_items oi
    where oi.order_id = any (v_order_ids)
  )
  order by v.id
  for update;

  for v_order_id in
    select o.id
    from public.orders o
    where o.id = any (v_order_ids)
    order by o.expires_at, o.id
  loop
    update public.orders
    set status = 'het_han'
    where id = v_order_id
      and status = 'cho_thanh_toan';

    if not found then
      continue;
    end if;

    for v_item in
      select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = v_order_id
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
        created_at
      )
      values (
        v_item.variant_id,
        v_order_id,
        v_item.quantity,
        'het_han',
        'Trả hàng do quá hạn thanh toán',
        v_now
      );
    end loop;

    v_expired := v_expired + 1;
  end loop;

  return jsonb_build_object(
    'expired', v_expired,
    'order_ids', to_jsonb(v_order_ids)
  );
end;
$$;

revoke all on function public.expire_orders(integer)
  from public, anon, authenticated;
grant execute on function public.expire_orders(integer)
  to service_role;

-- Lịch chạy mỗi phút; chạy lại migration không tạo job trùng.
create extension if not exists pg_cron;

do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'expire-orders'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'expire-orders',
    '* * * * *',
    'select public.expire_orders()'
  );
end;
$$;
