import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { loadComparisons } from "@/lib/recordings";

const suffix = randomUUID().slice(0, 8);
const piece = `Bài thử ${suffix}`;
const categoryIds: string[] = [];
const productIds: string[] = [];
let admin: SupabaseClient<Database>;

function must<T>({ data, error }: { data: T; error: unknown }): NonNullable<T> {
  if (error || !data) throw new Error("Không tạo được dữ liệu thử", { cause: error });
  return data;
}

beforeAll(async () => {
  const status: Record<string, string | undefined> = { ...process.env };
  if (!status.API_URL || !status.ANON_KEY || !status.SERVICE_ROLE_KEY) {
    const output = execSync("npx supabase status -o env", { encoding: "utf8" });
    for (const line of output.split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
      if (match) status[match[1]] = match[2];
    }
  }
  const read = (key: string) => (status[key] ?? "").replace(/^"|"$/g, "");
  process.env.NEXT_PUBLIC_SUPABASE_URL = read("API_URL");
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = read("ANON_KEY");
  admin = createClient<Database>(read("API_URL"), read("SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });

  for (const name of ["mot", "hai"]) {
    const category = must(
      await admin
        .from("categories")
        .insert({ name: `Loại ${name}`, slug: `so-${name}-${suffix}`, sort_order: 999 })
        .select("id")
        .single(),
    );
    categoryIds.push(category.id);
  }

  const add = async (
    name: string,
    category: number,
    alt: string,
    options: { draft?: boolean; hiddenVariant?: boolean } = {},
  ) => {
    const product = must(
      await admin
        .from("products")
        .insert({
          category_id: categoryIds[category],
          name,
          slug: `so-${name.toLowerCase()}-${suffix}`,
          price: 1_000_000,
          status: options.draft ? "draft" : "published",
        })
        .select("id")
        .single(),
    );
    productIds.push(product.id);
    const variant = must(
      await admin
        .from("variants")
        .insert({
          product_id: product.id,
          name: "Đỏ",
          price: 1_200_000,
          stock: 1,
          sku: `SO-${name}-${suffix}`,
          is_active: !options.hiddenVariant,
        })
        .select("id")
        .single(),
    );
    const common = {
      product_id: product.id,
      author: "Tiệm",
      license: "Của tiệm",
      source_url: "Tiệm tự thu",
    };
    const { error } = await admin.from("media").insert([
      { ...common, kind: "image", alt: "Sau", url: "https://example.com/2.jpg", sort_order: 2, variant_id: null },
      { ...common, kind: "image", alt: "Trước", url: "https://example.com/1.jpg", sort_order: 1, variant_id: null },
      { ...common, kind: "audio", alt, url: `https://example.com/${name}.mp3`, sort_order: 0, variant_id: name === "B" || options.hiddenVariant ? variant.id : null },
    ]);
    if (error) throw new Error("Không tạo được bản thu", { cause: error });
  };

  await add("A", 0, piece);
  await add("B", 0, `  ${piece.toUpperCase()} `);
  await add("Nhap", 0, piece, { draft: true });
  await add("An", 0, piece, { hiddenVariant: true });
  await add("KhacLoai", 1, piece);
  await add("KhacBai", 0, `${piece} khác`);
});

afterAll(async () => {
  await admin.from("products").delete().in("id", productIds);
  await admin.from("categories").delete().in("id", categoryIds);
});

it("chỉ ghép bản thu cùng bài, cùng danh mục, của món và phiên bản đang bán", async () => {
  const mine = (await loadComparisons()).filter((group) =>
    group.piece.toLowerCase().includes(suffix),
  );

  expect(mine).toHaveLength(1);
  const items = mine[0].recordings.toSorted((a, b) => a.name.localeCompare(b.name));
  expect(items.map(({ name, price, image }) => ({ name, price, image }))).toEqual([
    { name: "A", price: 1_000_000, image: "https://example.com/1.jpg" },
    { name: "B, Đỏ", price: 1_200_000, image: "https://example.com/1.jpg" },
  ]);
});
