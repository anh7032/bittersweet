-- Phiếu kiểm nhạc cụ trước khi giao. Mã phiếu chính là uuid ngẫu nhiên (122 bit),
-- không theo số thứ tự nên không đoán được phiếu khác.
create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  kind text not null check (kind in ('day', 'phim', 'trong', 'ken_sao')),
  product_name text not null,
  variant_name text not null,
  serial text,
  -- Chép cả tên mục kiểm, để sửa mẫu sau này không làm đổi phiếu đã in.
  results jsonb not null check (jsonb_typeof(results) = 'array'),
  note text check (char_length(note) <= 2000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 3),
  inspector_name text not null check (char_length(trim(inspector_name)) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index inspections_order_item_id_idx on public.inspections (order_item_id);
create index inspections_created_at_idx on public.inspections (created_at desc);

-- Khách không đọc thẳng bảng: ai đọc được bảng thì liệt kê được mọi mã.
-- Trang /phieu-kiem/[ma] đọc ở server theo đúng một mã.
alter table public.inspections enable row level security;
-- Không cho sửa: phiếu sai thì xóa rồi lập lại.
revoke all on table public.inspections from public, anon, authenticated, service_role;
grant select, insert, delete on table public.inspections to service_role;
