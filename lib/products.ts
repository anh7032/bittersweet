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
};

type ProductRow = {
  name: string;
  slug: string;
  price: number;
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
      "name, slug, price, brands(name), variants(price, stock), media(url, alt)",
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
