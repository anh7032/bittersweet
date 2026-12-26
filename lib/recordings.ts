import { createPublicClient } from "./db";

export type Recording = {
  id: string;
  url: string;
  /** Tên món, kèm phiên bản nếu bản thu của riêng một phiên bản. */
  name: string;
  slug: string;
  price: number;
  image: string | null;
  isSample: boolean;
  credit: string;
};

export type Comparison = {
  piece: string;
  category: string;
  recordings: Recording[];
};

/**
 * Bản thu cùng tên bài và cùng danh mục thì so được với nhau.
 * shortcut: đọc 500 bản thu mới nhất, chia trang khi tiệm có nhiều hơn.
 */
export async function loadComparisons(): Promise<Comparison[]> {
  const { data, error } = await createPublicClient()
    .from("media")
    .select(
      "id, url, alt, author, license, variant_id, variants(name, price), products!inner(name, slug, price, status, is_sample, categories(name, slug), media(url))",
    )
    .eq("kind", "audio")
    .eq("products.status", "published")
    .eq("products.media.kind", "image")
    .order("sort_order", { referencedTable: "products.media" })
    .limit(1, { referencedTable: "products.media" })
    .order("created_at", { ascending: false })
    .order("id")
    .limit(500);

  if (error) throw new Error("Không tải được bản thu", { cause: error });

  const groups = new Map<string, Comparison>();
  for (const row of data) {
    // Phiên bản đã ẩn thì khóa công khai không đọc được, bỏ luôn bản thu của nó.
    if (row.variant_id && !row.variants) continue;

    const product = row.products;
    const piece = row.alt.trim().replace(/\s+/g, " ");
    const key = `${product.categories.slug}|${piece.toLocaleLowerCase("vi")}`;
    const group = groups.get(key) ?? {
      piece,
      category: product.categories.name,
      recordings: [],
    };
    group.recordings.push({
      id: row.id,
      url: row.url,
      name: row.variants ? `${product.name}, ${row.variants.name}` : product.name,
      slug: product.slug,
      price: row.variants?.price ?? product.price,
      image: product.media[0]?.url ?? null,
      isSample: product.is_sample,
      credit: `${row.author}, ${row.license}`,
    });
    groups.set(key, group);
  }
  return [...groups.values()].filter((group) => group.recordings.length > 1);
}

/** Chọn bài và hai món từ URL; mã lạ hoặc trùng nhau thì lấy món khác trong cùng bài. */
export function pickPair(
  comparisons: Comparison[],
  a: unknown,
  b: unknown,
): { comparison: Comparison; pair: [Recording, Recording] } | null {
  const comparison =
    comparisons.find((group) => group.recordings.some((item) => item.id === a)) ??
    comparisons[0];
  if (!comparison) return null;

  const { recordings } = comparison;
  const first = recordings.find((item) => item.id === a) ?? recordings[0];
  const others = recordings.filter((item) => item !== first);
  return {
    comparison,
    pair: [first, others.find((item) => item.id === b) ?? others[0]],
  };
}
