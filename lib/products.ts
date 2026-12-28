import { cache } from "react";
import { z } from "zod";
import { createPublicClient } from "./db";
import { toUnit, type Unit } from "./units";

export const PRODUCTS_PAGE_SIZE = 24;

/** PostgREST trả mã này khi số trang vượt quá trang cuối. */
const OUT_OF_RANGE_CODE = "PGRST103";

const pageSchema = z.coerce.number().int().min(1).max(9999).catch(1);

/** Đọc số trang trên URL, giá trị sai thì về trang 1. */
export function parsePage(value: unknown): number {
  return pageSchema.parse(value);
}

export type ProductImage = { url: string; alt: string };

export type ProductCardData = {
  name: string;
  slug: string;
  brand: string | null;
  image: ProductImage | null;
  price: number;
  /** Các biến thể khác giá nhau: hiện "Từ" trước giá thấp nhất. */
  priceVaries: boolean;
  soldOut: boolean;
  isSample: boolean;
};

type ProductRow = {
  name: string;
  slug: string;
  price: number;
  is_sample: boolean;
  brands: { name: string } | null;
  variants: { price: number; stock: number }[];
  media: ProductImage[];
};

/** `variants` chỉ gồm biến thể đang bán vì khóa công khai không đọc được biến thể ẩn. */
export function toProductCard(row: ProductRow): ProductCardData {
  const prices = row.variants.map((variant) => variant.price);
  const lowest = prices.length > 0 ? Math.min(...prices) : row.price;

  return {
    name: row.name,
    slug: row.slug,
    brand: row.brands?.name ?? null,
    image: row.media[0] ?? null,
    price: lowest,
    priceVaries: prices.some((price) => price !== lowest),
    soldOut: row.variants.every((variant) => variant.stock === 0),
    isSample: row.is_sample,
  };
}

export type CategorySummary = {
  name: string;
  slug: string;
  productCount: number;
  image: ProductImage | null;
};

export async function loadCategories(): Promise<CategorySummary[]> {
  const { data, error } = await createPublicClient()
    .from("categories")
    .select(
      "name, slug, total:products(count), newest:products(media!inner(url, alt))",
    )
    .eq("newest.media.kind", "image")
    .order("sort_order")
    .order("created_at", { referencedTable: "newest", ascending: false })
    .limit(1, { referencedTable: "newest" })
    .order("sort_order", { referencedTable: "newest.media" })
    .limit(1, { referencedTable: "newest.media" });

  if (error) throw new Error("Không tải được danh mục", { cause: error });

  return data.map((row) => ({
    name: row.name,
    slug: row.slug,
    productCount: row.total[0]?.count ?? 0,
    image: row.newest[0]?.media[0] ?? null,
  }));
}

export type Category = { id: string; name: string; slug: string };

/** Dùng chung một lần đọc cho thẻ tiêu đề và nội dung trang. */
export const loadCategory = cache(
  async (slug: string): Promise<Category | null> => {
    const { data, error } = await createPublicClient()
      .from("categories")
      .select("id, name, slug")
      .eq("slug", slug)
      .maybeSingle();

    if (error) throw new Error("Không tải được danh mục", { cause: error });
    return data;
  },
);

export const CARD_COLUMNS =
  "id, name, slug, price, is_sample, brands(name), variants(price, stock), media(url, alt)";

/** Hàng mới của trang chủ: lần lượt mỗi danh mục một món mới nhất, để không loại nào chiếm hết chỗ. */
export async function loadNewestProducts(
  limit: number,
): Promise<ProductCardData[]> {
  const { data, error } = await createPublicClient()
    .from("categories")
    .select(`products(${CARD_COLUMNS})` as const)
    .eq("products.status", "published")
    .eq("products.media.kind", "image")
    .order("sort_order")
    .order("created_at", { referencedTable: "products", ascending: false })
    .order("id", { referencedTable: "products" })
    .order("sort_order", { referencedTable: "products.media" })
    .limit(limit, { referencedTable: "products" })
    .limit(1, { referencedTable: "products.media" });

  if (error) throw new Error("Không tải được hàng mới", { cause: error });
  return Array.from({ length: limit }, (_, round) =>
    data.flatMap((category) => category.products.slice(round, round + 1)),
  )
    .flat()
    .slice(0, limit)
    .map(toProductCard);
}

/** Hàng đang bán thật; hàng mẫu không đưa cho công cụ tìm kiếm. */
export async function loadSitemapProducts(): Promise<
  { slug: string; updatedAt: string }[]
> {
  const supabase = createPublicClient();
  const pageSize = 1000; // Supabase trả tối đa 1.000 dòng mỗi lần.
  const products: { slug: string; updatedAt: string }[] = [];

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("products")
      .select("slug, updated_at")
      .eq("status", "published")
      .eq("is_sample", false)
      .order("id")
      .range(from, from + pageSize - 1);

    if (error) throw new Error("Không tải được sitemap", { cause: error });
    products.push(
      ...data.map((row) => ({ slug: row.slug, updatedAt: row.updated_at })),
    );
    if (data.length < pageSize) return products;
  }
}

export type ProductPage = {
  items: ProductCardData[];
  total: number;
  page: number;
  totalPages: number;
};

export async function loadCategoryProducts(
  categoryId: string,
  page: number,
): Promise<ProductPage> {
  const from = (page - 1) * PRODUCTS_PAGE_SIZE;
  const { data, error, count } = await createPublicClient()
    .from("products")
    .select(
      CARD_COLUMNS,
      { count: "exact" },
    )
    .eq("category_id", categoryId)
    .eq("status", "published")
    .eq("media.kind", "image")
    .order("created_at", { ascending: false })
    .order("id")
    .order("sort_order", { referencedTable: "media" })
    .limit(1, { referencedTable: "media" })
    .range(from, from + PRODUCTS_PAGE_SIZE - 1);

  if (error?.code === OUT_OF_RANGE_CODE && page > 1) {
    return loadCategoryProducts(categoryId, 1);
  }
  if (error) throw new Error("Không tải được sản phẩm", { cause: error });

  const total = count ?? 0;
  return {
    items: data.map(toProductCard),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PRODUCTS_PAGE_SIZE)),
  };
}

export type Brand = { name: string; slug: string };

export async function loadBrands(): Promise<Brand[]> {
  const { data, error } = await createPublicClient()
    .from("brands")
    .select("name, slug")
    .order("name");

  if (error) throw new Error("Không tải được hãng", { cause: error });
  return data;
}

export const SEARCH_SORTS = ["moi-nhat", "gia-tang", "gia-giam"] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export type ProductSearchParams = {
  q: string;
  category: string | null;
  brand: string | null;
  priceMin: number | null;
  priceMax: number | null;
  inStock: boolean;
  sort: SearchSort;
  page: number;
};

/** Giá vượt quá giới hạn này coi như sai và bỏ qua, tránh tràn số nguyên của database. */
const MAX_SEARCH_PRICE = 2_000_000_000;

const searchQuerySchema = z.string().trim().max(100).catch("");
const searchSlugSchema = z
  .string()
  .trim()
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .nullable()
  .catch(null);
const searchPriceSchema = z.coerce
  .number()
  .int()
  .min(0)
  .max(MAX_SEARCH_PRICE);
const searchInStockSchema = z
  .literal("1")
  .transform(() => true)
  .catch(false);
const searchSortSchema = z.enum(SEARCH_SORTS).catch("moi-nhat");

function parseSearchPrice(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;

  const parsed = searchPriceSchema.safeParse(trimmed);
  return parsed.success ? parsed.data : null;
}

function singleValue(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Đọc bộ lọc trên URL; giá trị sai bị bỏ qua và dùng mặc định. */
export function parseSearchParams(
  input: Record<string, string | string[] | undefined>,
): ProductSearchParams {
  let priceMin = parseSearchPrice(singleValue(input["gia-tu"]));
  let priceMax = parseSearchPrice(singleValue(input["gia-den"]));

  // Khoảng giá ngược vẫn dùng được: coi như khách nhập nhầm hai đầu.
  if (priceMin !== null && priceMax !== null && priceMin > priceMax) {
    [priceMin, priceMax] = [priceMax, priceMin];
  }

  return {
    q: searchQuerySchema.parse(singleValue(input.q)),
    category: searchSlugSchema.parse(singleValue(input["danh-muc"])),
    brand: searchSlugSchema.parse(singleValue(input.hang)),
    priceMin,
    priceMax,
    inStock: searchInStockSchema.parse(singleValue(input["con-hang"])),
    sort: searchSortSchema.parse(singleValue(input["sap-xep"])),
    page: parsePage(singleValue(input.trang)),
  };
}

/** Dựng lại URL tìm kiếm, giữ đủ bộ lọc và bỏ các giá trị mặc định cho gọn. */
export function searchHref(
  params: ProductSearchParams,
  overrides: Partial<ProductSearchParams> = {},
): string {
  const merged = { ...params, ...overrides };
  const query = new URLSearchParams();

  if (merged.q) query.set("q", merged.q);
  if (merged.category) query.set("danh-muc", merged.category);
  if (merged.brand) query.set("hang", merged.brand);
  if (merged.priceMin !== null) query.set("gia-tu", String(merged.priceMin));
  if (merged.priceMax !== null) query.set("gia-den", String(merged.priceMax));
  if (merged.inStock) query.set("con-hang", "1");
  if (merged.sort !== "moi-nhat") query.set("sap-xep", merged.sort);
  if (merged.page > 1) query.set("trang", String(merged.page));

  const queryString = query.toString();
  return queryString ? `/tim-kiem?${queryString}` : "/tim-kiem";
}

const SEARCH_SORT_VALUES: Record<SearchSort, string> = {
  "moi-nhat": "newest",
  "gia-tang": "price_asc",
  "gia-giam": "price_desc",
};

const searchResultSchema = z.object({
  ids: z.array(z.string()),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  total_pages: z.number().int().positive(),
});

export async function loadSearchProducts(
  params: ProductSearchParams,
): Promise<ProductPage> {
  const client = createPublicClient();
  const { data, error } = await client.rpc("search_products", {
    p_query: params.q,
    p_category: params.category ?? undefined,
    p_brand: params.brand ?? undefined,
    p_price_min: params.priceMin ?? undefined,
    p_price_max: params.priceMax ?? undefined,
    p_in_stock: params.inStock,
    p_sort: SEARCH_SORT_VALUES[params.sort],
    p_page: params.page,
    p_page_size: PRODUCTS_PAGE_SIZE,
  });

  if (error) throw new Error("Không tìm được sản phẩm", { cause: error });

  const result = searchResultSchema.parse(data);
  const pageInfo = {
    total: result.total,
    page: result.page,
    totalPages: result.total_pages,
  };

  if (result.ids.length === 0) return { items: [], ...pageInfo };

  const { data: rows, error: rowsError } = await client
    .from("products")
    .select(CARD_COLUMNS)
    .in("id", result.ids)
    .eq("status", "published")
    .eq("media.kind", "image")
    .order("sort_order", { referencedTable: "media" })
    .limit(1, { referencedTable: "media" });

  if (rowsError) throw new Error("Không tải được sản phẩm", { cause: rowsError });

  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const items = result.ids
    .map((id) => rowsById.get(id))
    .filter((row) => row !== undefined)
    .map(toProductCard);

  return { items, ...pageInfo };
}

const specsSchema = z
  .record(z.string(), z.union([z.string(), z.number()]))
  .catch({});

export type ProductVariant = {
  id: string;
  name: string;
  sku: string;
  color: string | null;
  size: string | null;
  price: number;
  stock: number;
  /** Có khi biến thể là một món riêng theo số seri. */
  unit?: Unit | null;
};

/** Ảnh hoặc bản thu; `alt` là mô tả ảnh hoặc tên bản thu. */
export type ProductDetailMedia = ProductImage & {
  id: string;
  variantId: string | null;
  author: string;
  license: string;
  sourceUrl: string;
};

export type ProductDetail = {
  name: string;
  slug: string;
  description: string | null;
  price: number;
  brand: string | null;
  category: { name: string; slug: string };
  specs: [name: string, value: string][];
  variants: ProductVariant[];
  images: ProductDetailMedia[];
  sounds: ProductDetailMedia[];
  isSample: boolean;
};

/** Dùng chung một lần đọc cho thẻ tiêu đề và nội dung trang. */
export const loadProduct = cache(
  async (slug: string): Promise<ProductDetail | null> => {
    const { data, error } = await createPublicClient()
      .from("products")
      .select(
        "name, slug, description, price, is_sample, specs, brands(name), categories(name, slug), variants(id, name, sku, color, size, price, stock, units(serial, weight_grams, condition)), media(id, kind, url, alt, variant_id, author, license, source_url)",
      )
      .eq("slug", slug)
      .eq("status", "published")
      .order("price", { referencedTable: "variants" })
      .order("name", { referencedTable: "variants" })
      .order("sort_order", { referencedTable: "media" })
      .order("created_at", { referencedTable: "media" })
      .maybeSingle();

    if (error) throw new Error("Không tải được sản phẩm", { cause: error });
    if (!data) return null;

    // Ảnh và bản thu của biến thể đã ẩn thì không hiện.
    const activeIds = new Set(data.variants.map((variant) => variant.id));
    const media = data.media
      .filter((item) => !item.variant_id || activeIds.has(item.variant_id))
      .map((item) => ({
        id: item.id,
        kind: item.kind,
        url: item.url,
        alt: item.alt,
        variantId: item.variant_id,
        author: item.author,
        license: item.license,
        sourceUrl: item.source_url,
      }));

    return {
      name: data.name,
      slug: data.slug,
      description: data.description,
      price: data.price,
      brand: data.brands?.name ?? null,
      category: data.categories,
      specs: Object.entries(specsSchema.parse(data.specs)).map(
        ([name, value]) => [name, String(value)],
      ),
      variants: data.variants.map(({ units, ...variant }) => ({
        ...variant,
        unit: toUnit(units),
      })),
      isSample: data.is_sample,
      images: media.filter((item) => item.kind === "image"),
      sounds: media.filter((item) => item.kind === "audio"),
    };
  },
);

/** Dữ liệu cấu trúc schema.org để Google hiện giá và tình trạng hàng. */
export function productJsonLd(product: ProductDetail, siteUrl: string) {
  const url = new URL(`/san-pham/${product.slug}`, siteUrl).href;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description ?? undefined,
    image: product.images.map((image) => image.url),
    category: product.category.name,
    brand: product.brand
      ? { "@type": "Brand", name: product.brand }
      : undefined,
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      name: variant.name,
      sku: variant.sku,
      url,
      priceCurrency: "VND",
      price: variant.price,
      availability:
        variant.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
    })),
  };
}

const RELATED_COUNT = 4;

/** Món cùng loại có giá gần nhất; chưa ghi loại thì lấy cả danh mục. */
export async function loadRelatedProducts(
  product: Pick<ProductDetail, "slug" | "price" | "category" | "specs">,
): Promise<ProductCardData[]> {
  const kind = product.specs.find(([name]) => name === "Loại")?.[1];
  const near = (side: "up" | "down") => {
    const query = createPublicClient()
      .from("products")
      .select(`${CARD_COLUMNS}, categories!inner(slug)` as const)
      .eq("status", "published")
      .eq("categories.slug", product.category.slug)
      .eq("media.kind", "image")
      .neq("slug", product.slug)
      .order("price", { ascending: side === "up" })
      .order("id")
      .order("sort_order", { referencedTable: "media" })
      .limit(1, { referencedTable: "media" })
      .limit(RELATED_COUNT);
    if (kind) query.eq("specs->>Loại", kind);
    return side === "up"
      ? query.gte("price", product.price)
      : query.lt("price", product.price);
  };

  const results = await Promise.all([near("up"), near("down")]);
  const rows = results.flatMap(({ data, error }) => {
    if (error) throw new Error("Không tải được món cùng loại", { cause: error });
    return data;
  });
  return rows
    .sort((a, b) => Math.abs(a.price - product.price) - Math.abs(b.price - product.price))
    .slice(0, RELATED_COUNT)
    .map(toProductCard);
}
