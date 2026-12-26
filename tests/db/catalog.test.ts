import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { createPublicClient } from "@/lib/db";
import { loadSitemapProducts } from "@/lib/products";

function readStatusEnv(): Record<string, string> {
  const output = execSync("npx supabase status -o env", { encoding: "utf8" });
  const values: Record<string, string> = {};

  for (const line of output.split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (match) {
      values[match[1]] = match[2].replace(/^"|"$/g, "");
    }
  }

  return values;
}

function localEnv() {
  const status: Record<string, string> =
    process.env.API_URL && process.env.ANON_KEY && process.env.SERVICE_ROLE_KEY
      ? {}
      : readStatusEnv();

  const get = (key: "API_URL" | "ANON_KEY" | "SERVICE_ROLE_KEY") =>
    (process.env[key] ?? status[key] ?? "").replace(/^"|"$/g, "");

  const apiUrl = get("API_URL");
  const anonKey = get("ANON_KEY");
  const serviceRoleKey = get("SERVICE_ROLE_KEY");

  if (!apiUrl || !anonKey || !serviceRoleKey) {
    throw new Error(
      "Thiếu API_URL, ANON_KEY hoặc SERVICE_ROLE_KEY của Supabase local",
    );
  }

  return { apiUrl, anonKey, serviceRoleKey };
}

let admin: SupabaseClient<Database>;
let anon: SupabaseClient<Database>;
let suffix = "";
let categoryId = "";
let brandId = "";
let publishedId = "";
let draftId = "";
let publishedVariantId = "";
let draftVariantId = "";
let publishedMediaId = "";

beforeAll(async () => {
  const env = localEnv();
  process.env.NEXT_PUBLIC_SUPABASE_URL = env.apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.anonKey;

  admin = createClient<Database>(env.apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false },
  });
  anon = createPublicClient();
  suffix = randomUUID().slice(0, 8);

  const { data: category, error: categoryError } = await admin
    .from("categories")
    .insert({
      name: "Đàn tranh",
      slug: `dan-tranh-${suffix}`,
      sort_order: 1,
    })
    .select("id")
    .single();
  expect(categoryError).toBeNull();
  categoryId = category!.id;

  const { data: brand, error: brandError } = await admin
    .from("brands")
    .insert({ name: "Bittersweet Test", slug: `brand-${suffix}` })
    .select("id")
    .single();
  expect(brandError).toBeNull();
  brandId = brand!.id;

  const { data: published, error: publishedError } = await admin
    .from("products")
    .insert({
      category_id: categoryId,
      brand_id: brandId,
      name: "Đàn tranh đang bán",
      slug: `dan-tranh-dang-ban-${suffix}`,
      price: 2500000,
      specs: { day: 16 },
      status: "published",
    })
    .select("id")
    .single();
  expect(publishedError).toBeNull();
  publishedId = published!.id;

  const { data: draft, error: draftError } = await admin
    .from("products")
    .insert({
      category_id: categoryId,
      name: "Đàn tranh bản nháp",
      slug: `dan-tranh-nhap-${suffix}`,
      price: 1800000,
      status: "draft",
    })
    .select("id")
    .single();
  expect(draftError).toBeNull();
  draftId = draft!.id;

  const { data: publicVariant, error: publicVariantError } = await admin
    .from("variants")
    .insert({
      product_id: publishedId,
      name: "Gỗ mun",
      sku: `PUB-${suffix}`,
      color: "Nâu",
      size: "16 dây",
      price: 2500000,
      stock: 5,
      reserved: 1,
    })
    .select("id")
    .single();
  expect(publicVariantError).toBeNull();
  publishedVariantId = publicVariant!.id;

  const { data: hiddenVariant, error: hiddenVariantError } = await admin
    .from("variants")
    .insert({
      product_id: draftId,
      name: "Gỗ hương",
      sku: `DRAFT-${suffix}`,
      price: 1800000,
      stock: 3,
    })
    .select("id")
    .single();
  expect(hiddenVariantError).toBeNull();
  draftVariantId = hiddenVariant!.id;

  const { data: publicMedia, error: publicMediaError } = await admin
    .from("media")
    .insert({
      product_id: publishedId,
      variant_id: publishedVariantId,
      url: `https://example.com/${suffix}/dan-tranh.jpg`,
      kind: "image",
      alt: "Đàn tranh gỗ mun đặt trên chân đàn",
      source_url: "https://example.com/nguon-anh",
      author: "Chủ tiệm",
      license: "Ảnh tự chụp",
    })
    .select("id")
    .single();
  expect(publicMediaError).toBeNull();
  publishedMediaId = publicMedia!.id;

  const { error: hiddenMediaError } = await admin.from("media").insert({
    product_id: draftId,
    variant_id: draftVariantId,
    url: `https://example.com/${suffix}/dan-tranh-nhap.jpg`,
    kind: "image",
    alt: "Ảnh nháp",
    source_url: "https://example.com/nguon-anh",
    author: "Chủ tiệm",
    license: "Ảnh tự chụp",
  });
  expect(hiddenMediaError).toBeNull();
});

afterAll(async () => {
  if (!admin) return;

  const productIds = [publishedId, draftId].filter(Boolean);
  if (productIds.length > 0) {
    await admin.from("products").delete().in("id", productIds);
  }
  if (categoryId) {
    await admin.from("categories").delete().eq("id", categoryId);
  }
  if (brandId) {
    await admin.from("brands").delete().eq("id", brandId);
  }
});

it("tự cập nhật updated_at khi sửa sản phẩm", async () => {
  const { data, error } = await admin
    .from("products")
    .update({ price: 1900000 })
    .eq("id", draftId)
    .select("created_at, updated_at")
    .single();
  expect(error).toBeNull();
  expect(Date.parse(data!.updated_at)).toBeGreaterThan(
    Date.parse(data!.created_at),
  );
});

describe("RLS với khóa công khai", () => {
  it("đọc được sản phẩm đang bán và không thấy bản nháp", async () => {
    const { data, error } = await anon
      .from("products")
      .select("id, name, status")
      .in("id", [publishedId, draftId]);

    expect(error).toBeNull();
    expect(data).toEqual([
      {
        id: publishedId,
        name: "Đàn tranh đang bán",
        status: "published",
      },
    ]);

    const draft = await anon
      .from("products")
      .select("id")
      .eq("id", draftId);
    expect(draft.error).toBeNull();
    expect(draft.data).toEqual([]);
  });

  it("đọc được danh mục và hãng", async () => {
    const category = await anon
      .from("categories")
      .select("id, name")
      .eq("id", categoryId);
    expect(category.error).toBeNull();
    expect(category.data).toEqual([{ id: categoryId, name: "Đàn tranh" }]);

    const brand = await anon
      .from("brands")
      .select("id, name")
      .eq("id", brandId);
    expect(brand.error).toBeNull();
    expect(brand.data).toEqual([
      { id: brandId, name: "Bittersweet Test" },
    ]);
  });

  it("chỉ thấy biến thể và media của sản phẩm đang bán", async () => {
    const variants = await anon
      .from("variants")
      .select("id, sku")
      .in("id", [publishedVariantId, draftVariantId]);
    expect(variants.error).toBeNull();
    expect(variants.data).toEqual([
      { id: publishedVariantId, sku: `PUB-${suffix}` },
    ]);

    const media = await anon
      .from("media")
      .select("id, product_id")
      .in("product_id", [publishedId, draftId]);
    expect(media.error).toBeNull();
    expect(media.data).toEqual([
      { id: publishedMediaId, product_id: publishedId },
    ]);
  });

  it("không thêm, sửa hoặc xóa được bảng nào", async () => {
    const attempts: [string, () => PromiseLike<{ error: unknown }>][] = [
      [
        "thêm danh mục",
        () =>
          anon
            .from("categories")
            .insert({ name: "Lậu", slug: `lau-${suffix}` }),
      ],
      [
        "sửa danh mục",
        () =>
          anon
            .from("categories")
            .update({ name: "Bị sửa" })
            .eq("id", categoryId),
      ],
      [
        "xóa danh mục",
        () => anon.from("categories").delete().eq("id", categoryId),
      ],
      [
        "thêm hãng",
        () =>
          anon.from("brands").insert({ name: "Lậu", slug: `lau-${suffix}` }),
      ],
      [
        "sửa hãng",
        () =>
          anon.from("brands").update({ name: "Bị sửa" }).eq("id", brandId),
      ],
      ["xóa hãng", () => anon.from("brands").delete().eq("id", brandId)],
      [
        "thêm sản phẩm",
        () =>
          anon.from("products").insert({
            category_id: categoryId,
            name: "Lậu",
            slug: `lau-${suffix}`,
            price: 1000,
          }),
      ],
      [
        "sửa giá sản phẩm",
        () =>
          anon
            .from("products")
            .update({ price: 1 })
            .eq("id", publishedId),
      ],
      [
        "xóa sản phẩm",
        () => anon.from("products").delete().eq("id", publishedId),
      ],
      [
        "thêm biến thể",
        () =>
          anon.from("variants").insert({
            product_id: publishedId,
            name: "Lậu",
            sku: `LAU-${suffix}`,
            price: 1000,
          }),
      ],
      [
        "sửa tồn biến thể",
        () =>
          anon
            .from("variants")
            .update({ stock: 999 })
            .eq("id", publishedVariantId),
      ],
      [
        "xóa biến thể",
        () => anon.from("variants").delete().eq("id", publishedVariantId),
      ],
      [
        "thêm media",
        () =>
          anon.from("media").insert({
            product_id: publishedId,
            url: `https://example.com/${suffix}/lau.jpg`,
            alt: "Lậu",
            source_url: "https://example.com/nguon-anh",
            author: "Lậu",
            license: "Lậu",
          }),
      ],
      [
        "sửa media",
        () =>
          anon
            .from("media")
            .update({ alt: "Bị sửa" })
            .eq("id", publishedMediaId),
      ],
      [
        "xóa media",
        () => anon.from("media").delete().eq("id", publishedMediaId),
      ],
    ];

    for (const [label, run] of attempts) {
      const { error } = await run();
      expect(error, label).not.toBeNull();
    }

    const product = await admin
      .from("products")
      .select("name, price")
      .eq("id", publishedId)
      .single();
    expect(product.error).toBeNull();
    expect(product.data).toEqual({
      name: "Đàn tranh đang bán",
      price: 2500000,
    });

    const category = await admin
      .from("categories")
      .select("name")
      .eq("id", categoryId)
      .single();
    expect(category.error).toBeNull();
    expect(category.data).toEqual({ name: "Đàn tranh" });
  });
});

describe("sitemap", () => {
  it("chỉ có hàng đang bán thật, không có bản nháp và hàng mẫu", async () => {
    const { data } = await admin
      .from("products")
      .select("id, slug")
      .in("id", [publishedId, draftId]);
    const slugOf = (id: string) => data!.find((row) => row.id === id)!.slug;
    const slugs = async () =>
      (await loadSitemapProducts()).map((product) => product.slug);

    const before = await slugs();
    expect(before).toContain(slugOf(publishedId));
    expect(before).not.toContain(slugOf(draftId));

    await admin.from("products").update({ is_sample: true }).eq("id", publishedId);
    const after = await slugs();
    await admin.from("products").update({ is_sample: false }).eq("id", publishedId);
    expect(after).not.toContain(slugOf(publishedId));
  });
});
