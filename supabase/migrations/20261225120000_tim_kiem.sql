-- Tìm kiếm không dấu, lọc và sắp xếp sản phẩm.
-- search_text lưu tên sản phẩm + hãng + danh mục, đã bỏ dấu, viết thường và đổi đ thành d.
-- Hàm search_products chạy security invoker để RLS vẫn lọc đúng theo người gọi.

create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- unaccent() là stable chứ không phải immutable nên phải bọc lại mới dùng được trong index.
-- Từ điển unaccent cố định từ lúc tạo extension; đổi từ điển thì phải cập nhật lại search_text và index.
create function public.search_normalize(p_text text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select translate(
    lower(extensions.unaccent('extensions.unaccent'::regdictionary, p_text)),
    'đĐ',
    'dd'
  )
$$;

comment on function public.search_normalize(text)
  is 'Chữ thường, bỏ dấu tiếng Việt, đ thành d.';

create function public.product_search_text(
  p_name text,
  p_brand text,
  p_category text
)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select public.search_normalize(
    concat_ws(' ', p_name, p_brand, p_category)
  )
$$;

alter table public.products
  add column search_text text not null default '';

update public.products p
set search_text = public.product_search_text(
  p.name,
  (select b.name from public.brands b where b.id = p.brand_id),
  (select c.name from public.categories c where c.id = p.category_id)
);

create index products_search_text_trgm_idx
  on public.products using gin (search_text extensions.gin_trgm_ops);

-- search_text tự cập nhật khi sản phẩm đổi tên, hãng hoặc danh mục.
create function public.products_search_text_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_text := public.product_search_text(
    new.name,
    (select b.name from public.brands b where b.id = new.brand_id),
    (select c.name from public.categories c where c.id = new.category_id)
  );
  return new;
end;
$$;

create trigger products_search_text_sync
  before insert or update of name, brand_id, category_id on public.products
  for each row execute function public.products_search_text_sync();

-- Đổi tên hãng thì cập nhật search_text của các sản phẩm thuộc hãng đó.
create function public.brands_search_text_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.products p
  set search_text = public.product_search_text(p.name, new.name, c.name)
  from public.categories c
  where p.brand_id = new.id
    and c.id = p.category_id;
  return new;
end;
$$;

create trigger brands_search_text_sync
  after update of name on public.brands
  for each row
  when (old.name is distinct from new.name)
  execute function public.brands_search_text_sync();

-- Đổi tên danh mục thì cập nhật search_text của các sản phẩm trong danh mục đó.
create function public.categories_search_text_sync()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.products p
  set search_text = public.product_search_text(
    p.name,
    (select b.name from public.brands b where b.id = p.brand_id),
    new.name
  )
  where p.category_id = new.id;
  return new;
end;
$$;

create trigger categories_search_text_sync
  after update of name on public.categories
  for each row
  when (old.name is distinct from new.name)
  execute function public.categories_search_text_sync();

-- Trả về id các sản phẩm đang bán của một trang, kèm tổng số và trang hiệu lực.
-- Trang vượt quá trang cuối thì về trang 1. Ký tự %, _ và \ trong p_query được coi là chữ thường.
create function public.search_products(
  p_query text default '',
  p_category text default null,
  p_brand text default null,
  p_price_min integer default null,
  p_price_max integer default null,
  p_in_stock boolean default false,
  p_sort text default 'newest',
  p_page integer default 1,
  p_page_size integer default 24
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
with params as (
  select
    least(greatest(coalesce(p_page_size, 24), 1), 100) as page_size,
    array(
      select
        '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      from unnest(
        regexp_split_to_array(
          btrim(public.search_normalize(coalesce(p_query, ''))),
          '\s+'
        )
      ) as term
      where term <> ''
    ) as patterns
),
variant_stats as (
  select
    v.product_id,
    min(v.price) filter (where v.is_active) as min_active_price,
    bool_or(v.is_active and v.stock > 0) as in_stock
  from public.variants v
  group by v.product_id
),
matched as (
  select
    p.id,
    p.created_at,
    coalesce(vs.min_active_price, p.price) as effective_price,
    coalesce(vs.in_stock, false) as in_stock
  from public.products p
  join public.categories c on c.id = p.category_id
  left join public.brands b on b.id = p.brand_id
  left join variant_stats vs on vs.product_id = p.id
  cross join params pr
  where p.status = 'published'
    and (p_category is null or c.slug = p_category)
    and (p_brand is null or b.slug = p_brand)
    and (
      cardinality(pr.patterns) = 0
      or not exists (
        select 1
        from unnest(pr.patterns) as pat
        where p.search_text not like pat escape '\'
      )
    )
),
filtered as (
  select m.*
  from matched m
  where (p_price_min is null or m.effective_price >= p_price_min)
    and (p_price_max is null or m.effective_price <= p_price_max)
    and (not coalesce(p_in_stock, false) or m.in_stock)
),
ranked as (
  select
    f.id,
    row_number() over (
      order by
        case
          when p_sort = 'price_asc' then f.effective_price
          when p_sort = 'price_desc' then -f.effective_price
        end,
        f.created_at desc,
        f.id
    ) as rn
  from filtered f
),
counted as (
  select count(*)::integer as total from ranked
),
paged as (
  select
    case
      when p_page is null
        or p_page < 1
        or p_page > greatest(1, (c.total + pr.page_size - 1) / pr.page_size)
      then 1
      else p_page
    end as page,
    c.total,
    greatest(1, (c.total + pr.page_size - 1) / pr.page_size) as total_pages,
    pr.page_size
  from counted c
  cross join params pr
)
select jsonb_build_object(
  'ids',
  coalesce(
    (
      select jsonb_agg(r.id order by r.rn)
      from ranked r
      cross join paged pg
      where r.rn > (pg.page - 1) * pg.page_size
        and r.rn <= pg.page * pg.page_size
    ),
    '[]'::jsonb
  ),
  'total', pg.total,
  'page', pg.page,
  'total_pages', pg.total_pages
)
from paged pg;
$$;

comment on function public.search_products(text, text, text, integer, integer, boolean, text, integer, integer)
  is 'Tìm và lọc sản phẩm đang bán; trả id của trang, tổng số và trang hiệu lực.';

grant execute on function public.search_products(text, text, text, integer, integer, boolean, text, integer, integer)
  to anon, authenticated, service_role;
