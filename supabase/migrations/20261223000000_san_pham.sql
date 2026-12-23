-- Danh mục và hãng
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

-- Sản phẩm
create type public.product_status as enum ('draft', 'published', 'archived');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete restrict,
  brand_id uuid references public.brands (id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  price integer not null check (price >= 0),
  specs jsonb not null default '{}'::jsonb,
  status public.product_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null,
  sku text not null unique,
  color text,
  size text,
  price integer not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  reserved integer not null default 0 check (reserved >= 0 and reserved <= stock),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.variants (id) on delete cascade,
  url text not null,
  kind text not null default 'image' check (kind in ('image', 'audio')),
  alt text not null,
  source_url text not null,
  author text not null,
  license text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index products_category_id_idx on public.products (category_id);
create index products_brand_id_idx on public.products (brand_id);
create index products_status_idx on public.products (status);
create index variants_product_id_idx on public.variants (product_id);
create index media_product_id_idx on public.media (product_id);
create index media_variant_id_idx on public.media (variant_id);

-- Bật RLS cho mọi bảng
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.variants enable row level security;
alter table public.media enable row level security;

-- Khóa công khai chỉ được đọc, không được ghi
revoke all on table public.categories, public.brands, public.products, public.variants, public.media
  from anon, authenticated;
grant select on table public.categories, public.brands to anon, authenticated;
grant select on table public.products, public.variants, public.media to anon, authenticated;

create policy "Danh mục được đọc công khai"
  on public.categories for select
  to anon, authenticated
  using (true);

create policy "Hãng được đọc công khai"
  on public.brands for select
  to anon, authenticated
  using (true);

create policy "Chỉ sản phẩm đang bán được đọc công khai"
  on public.products for select
  to anon, authenticated
  using (status = 'published');

create policy "Biến thể của sản phẩm đang bán được đọc công khai"
  on public.variants for select
  to anon, authenticated
  using (
    is_active
    and exists (
      select 1
      from public.products p
      where p.id = variants.product_id
        and p.status = 'published'
    )
  );

create policy "Media của sản phẩm đang bán được đọc công khai"
  on public.media for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.products p
      where p.id = media.product_id
        and p.status = 'published'
    )
  );

-- updated_at tự đổi mỗi lần sửa sản phẩm
create extension if not exists moddatetime with schema extensions;
create trigger products_updated_at
  before update on public.products
  for each row execute function extensions.moddatetime(updated_at);
