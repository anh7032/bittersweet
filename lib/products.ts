import { cache } from "react";
import { z } from "zod";
import { createPublicClient } from "./db";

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

const CARD_COLUMNS =
  "name, slug, price, is_sample, brands(name), variants(price, stock), media(url, alt)";

export async function loadNewestProducts(
  limit: number,
): Promise<ProductCardData[]> {
  const { data, error } = await createPublicClient()
    .from("products")
    .select(CARD_COLUMNS)
    .eq("status", "published")
    .eq("media.kind", "image")
    .order("created_at", { ascending: false })
    .order("id")
    .order("sort_order", { referencedTable: "media" })
    .limit(1, { referencedTable: "media" })
    .limit(limit);

  if (error) throw new Error("Không tải được hàng mới", { cause: error });
  return data.map(toProductCard);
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
};

export type ProductDetailImage = ProductImage & {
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
  images: ProductDetailImage[];
  isSample: boolean;
};

/** Dùng chung một lần đọc cho thẻ tiêu đề và nội dung trang. */
export const loadProduct = cache(
  async (slug: string): Promise<ProductDetail | null> => {
    const { data, error } = await createPublicClient()
      .from("products")
      .select(
        "name, slug, description, price, is_sample, specs, brands(name), categories(name, slug), variants(id, name, sku, color, size, price, stock), media(id, url, alt, variant_id, author, license, source_url)",
      )
      .eq("slug", slug)
      .eq("status", "published")
      .eq("media.kind", "image")
      .order("price", { referencedTable: "variants" })
      .order("name", { referencedTable: "variants" })
      .order("sort_order", { referencedTable: "media" })
      .order("created_at", { referencedTable: "media" })
      .maybeSingle();

    if (error) throw new Error("Không tải được sản phẩm", { cause: error });
    if (!data) return null;

    // Ảnh của biến thể đã ẩn thì không hiện.
    const activeIds = new Set(data.variants.map((variant) => variant.id));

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
      variants: data.variants,
      isSample: data.is_sample,
      images: data.media
        .filter((image) => !image.variant_id || activeIds.has(image.variant_id))
        .map((image) => ({
          id: image.id,
          url: image.url,
          alt: image.alt,
          variantId: image.variant_id,
          author: image.author,
          license: image.license,
          sourceUrl: image.source_url,
        })),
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
