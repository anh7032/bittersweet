-- Ghi người thực hiện vào từng lần đổi tồn kho và đánh index cho lịch sử theo biến thể
alter table public.stock_moves
  add column created_by uuid references auth.users (id) on delete set null;

create index stock_moves_variant_created_idx
  on public.stock_moves (variant_id, created_at desc, id desc);

-- Ghi nhận tồn ban đầu cho biến thể đã có tồn nhưng chưa có stock_moves khớp
insert into public.stock_moves (variant_id, quantity, reason, note)
select
  v.id,
  v.stock - coalesce(m.total, 0),
  'kiem_kho',
  'Ghi nhận tồn ban đầu'
from public.variants v
left join (
  select variant_id, sum(quantity) as total
  from public.stock_moves
  group by variant_id
) m on m.variant_id = v.id
where v.stock <> coalesce(m.total, 0);

-- Nhập hàng: khóa dòng biến thể, cộng tồn khả dụng, ghi stock_moves trong cùng giao dịch
create or replace function public.restock_variant(
  p_variant_id uuid,
  p_quantity integer,
  p_actor_id uuid,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev_stock integer;
  v_reserved integer;
  v_new_stock integer;
  v_new_stock_big bigint;
  v_note text;
  v_now timestamptz := now();
  v_move_id bigint;
  v_created_at timestamptz;
begin
  if p_variant_id is null then
    raise exception 'Không tìm thấy biến thể' using errcode = 'P0002';
  end if;

  if p_quantity is null or p_quantity not between 1 and 1000000 then
    raise exception 'Số lượng nhập hàng không hợp lệ' using errcode = '22023';
  end if;

  v_note := nullif(trim(coalesce(p_note, '')), '');
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Ghi chú tối đa 500 ký tự' using errcode = '22023';
  end if;

  if p_actor_id is null or not exists (
    select 1
    from public.profiles pr
    where pr.id = p_actor_id
      and pr.role in ('nhan_vien', 'chu_tiem')
  ) then
    raise exception 'Người thực hiện không có quyền quản trị' using errcode = '42501';
  end if;

  select v.stock, v.reserved
  into v_prev_stock, v_reserved
  from public.variants v
  where v.id = p_variant_id
  for update;

  if not found then
    raise exception 'Không tìm thấy biến thể' using errcode = 'P0002';
  end if;

  v_new_stock_big := v_prev_stock::bigint + p_quantity;
  if v_new_stock_big > 2147483647 then
    raise exception 'Tồn kho vượt giới hạn' using errcode = '22003';
  end if;
  v_new_stock := v_new_stock_big::integer;

  update public.variants
  set stock = v_new_stock
  where id = p_variant_id;

  insert into public.stock_moves (
    variant_id,
    quantity,
    reason,
    note,
    created_by,
    created_at
  )
  values (
    p_variant_id,
    p_quantity,
    'nhap_hang',
    v_note,
    p_actor_id,
    v_now
  )
  returning id, created_at into v_move_id, v_created_at;

  return jsonb_build_object(
    'variant_id', p_variant_id,
    'stock', v_new_stock,
    'reserved', v_reserved,
    'quantity', p_quantity,
    'move_id', v_move_id,
    'reason', 'nhap_hang',
    'note', v_note,
    'created_by', p_actor_id,
    'created_at', v_created_at
  );
end;
$$;

revoke all on function public.restock_variant(uuid, integer, uuid, text)
  from public, anon, authenticated;
grant execute on function public.restock_variant(uuid, integer, uuid, text)
  to service_role;

-- Kiểm kho: p_counted là số đếm thực tế trên kệ, gồm cả hàng đang giữ cho đơn.
-- stock mới = số đếm - reserved; số đếm nhỏ hơn reserved thì từ chối.
create or replace function public.stocktake_variant(
  p_variant_id uuid,
  p_counted integer,
  p_actor_id uuid,
  p_note text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prev_stock integer;
  v_reserved integer;
  v_new_stock integer;
  v_delta integer;
  v_changed boolean;
  v_note text;
  v_now timestamptz := now();
  v_move_id bigint;
  v_created_at timestamptz;
begin
  if p_variant_id is null then
    raise exception 'Không tìm thấy biến thể' using errcode = 'P0002';
  end if;

  if p_counted is null or p_counted not between 0 and 2147483647 then
    raise exception 'Số đếm trên kệ không hợp lệ' using errcode = '22023';
  end if;

  v_note := nullif(trim(coalesce(p_note, '')), '');
  if v_note is null then
    raise exception 'Cần ghi lý do kiểm kho' using errcode = '22023';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'Lý do kiểm kho tối đa 500 ký tự' using errcode = '22023';
  end if;

  if p_actor_id is null or not exists (
    select 1
    from public.profiles pr
    where pr.id = p_actor_id
      and pr.role in ('nhan_vien', 'chu_tiem')
  ) then
    raise exception 'Người thực hiện không có quyền quản trị' using errcode = '42501';
  end if;

  select v.stock, v.reserved
  into v_prev_stock, v_reserved
  from public.variants v
  where v.id = p_variant_id
  for update;

  if not found then
    raise exception 'Không tìm thấy biến thể' using errcode = 'P0002';
  end if;

  if p_counted < v_reserved then
    raise exception 'Số đếm trên kệ (%) nhỏ hơn số đang giữ cho đơn (%). Kiểm tra lại hàng đang giữ trước khi kiểm kho.',
      p_counted, v_reserved
      using errcode = 'P0001';
  end if;

  v_new_stock := p_counted - v_reserved;
  v_delta := v_new_stock - v_prev_stock;
  v_changed := v_delta <> 0;

  if v_changed then
    update public.variants
    set stock = v_new_stock
    where id = p_variant_id;

    insert into public.stock_moves (
      variant_id,
      quantity,
      reason,
      note,
      created_by,
      created_at
    )
    values (
      p_variant_id,
      v_delta,
      'kiem_kho',
      v_note,
      p_actor_id,
      v_now
    )
    returning id, created_at into v_move_id, v_created_at;
  end if;

  return jsonb_build_object(
    'variant_id', p_variant_id,
    'stock', v_new_stock,
    'reserved', v_reserved,
    'counted', p_counted,
    'previous_stock', v_prev_stock,
    'delta', v_delta,
    'changed', v_changed,
    'move_id', v_move_id,
    'reason', 'kiem_kho',
    'note', v_note,
    'created_by', p_actor_id,
    'created_at', v_created_at
  );
end;
$$;

revoke all on function public.stocktake_variant(uuid, integer, uuid, text)
  from public, anon, authenticated;
grant execute on function public.stocktake_variant(uuid, integer, uuid, text)
  to service_role;
