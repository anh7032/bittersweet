-- Hàng cũ, hàng thủ công: mỗi món một số seri.
-- Một món là một biến thể có tối đa 1 cái, nên giỏ hàng, đặt hàng, hết hạn giữ
-- và đổi trả dùng lại nguyên đường khóa tồn kho đang có.
create table public.units (
  variant_id uuid primary key references public.variants (id) on delete cascade,
  serial text not null unique check (serial ~ '^[A-Z0-9][A-Z0-9._-]{0,59}$'),
  weight_grams integer check (weight_grams between 1 and 1000000),
  condition text not null check (char_length(trim(condition)) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.units enable row level security;

-- Chỉ create_unit và update_unit ghi được bảng này.
revoke all on table public.units from public, anon, authenticated, service_role;
grant select on table public.units to anon, authenticated, service_role;

-- RLS của variants áp luôn ở đây: biến thể ẩn hay sản phẩm nháp thì không đọc được.
create policy "Món của biến thể đang bán được đọc công khai"
  on public.units for select
  to anon, authenticated
  using (exists (select 1 from public.variants v where v.id = units.variant_id));

-- Chặn ở database: món có seri không bao giờ vượt quá 1 cái, kể cả nhập kho nhầm.
create or replace function public.guard_unit_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stock + new.reserved > 1
    and exists (select 1 from public.units u where u.variant_id = new.id)
  then
    raise exception 'Món có số seri chỉ có đúng một cái, không nhập thêm được'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_unit_stock() from public, anon, authenticated, service_role;

create trigger variants_guard_unit_stock
  before update of stock, reserved on public.variants
  for each row execute function public.guard_unit_stock();

-- Tạo biến thể, nhập kho 1 cái và ghi thông tin món trong cùng giao dịch
create or replace function public.create_unit(
  p_product_id uuid,
  p_serial text,
  p_price integer,
  p_weight_grams integer,
  p_condition text,
  p_actor_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_variant_id uuid;
begin
  if p_actor_id is null or not exists (
    select 1
    from public.profiles pr
    where pr.id = p_actor_id
      and pr.role in ('nhan_vien', 'chu_tiem')
  ) then
    raise exception 'Người thực hiện không có quyền quản trị' using errcode = '42501';
  end if;

  insert into public.variants (product_id, name, sku, price, stock)
  values (p_product_id, 'Seri ' || p_serial, p_serial, p_price, 1)
  returning id into v_variant_id;

  insert into public.units (variant_id, serial, weight_grams, condition)
  values (v_variant_id, p_serial, p_weight_grams, trim(p_condition));

  insert into public.stock_moves (variant_id, quantity, reason, note, created_by)
  values (v_variant_id, 1, 'nhap_hang', 'Nhập món seri ' || p_serial, p_actor_id);

  return v_variant_id;
end;
$$;

revoke all on function public.create_unit(uuid, text, integer, integer, text, uuid)
  from public, anon, authenticated;
grant execute on function public.create_unit(uuid, text, integer, integer, text, uuid)
  to service_role;

-- Sửa thông tin món; tên và SKU còn theo seri cũ thì đổi theo, đã đặt tên riêng thì giữ
create or replace function public.update_unit(
  p_product_id uuid,
  p_variant_id uuid,
  p_serial text,
  p_weight_grams integer,
  p_condition text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_serial text;
begin
  select u.serial into v_old_serial
  from public.units u
  join public.variants v on v.id = u.variant_id
  where u.variant_id = p_variant_id
    and v.product_id = p_product_id
  for update;

  if not found then
    raise exception 'Không tìm thấy món' using errcode = 'P0002';
  end if;

  update public.units
  set serial = p_serial, weight_grams = p_weight_grams, condition = trim(p_condition)
  where variant_id = p_variant_id;

  update public.variants
  set
    name = case when name = 'Seri ' || v_old_serial then 'Seri ' || p_serial else name end,
    sku = case when sku = v_old_serial then p_serial else sku end
  where id = p_variant_id;
end;
$$;

revoke all on function public.update_unit(uuid, uuid, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.update_unit(uuid, uuid, text, integer, text)
  to service_role;
