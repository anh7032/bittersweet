import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import {
  loadBrands,
  loadSearchProducts,
  parseSearchParams,
  PRODUCTS_PAGE_SIZE,
} from "@/lib/products";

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

const suffix = randomUUID().slice(0, 8);
const mainCount = PRODUCTS_PAGE_SIZE + 2;
const categorySlug = `t14-dm-${suffix}`;
const category2Slug = `t14-dm2-${suffix}`;
const brandSlug = `t14-h-${suffix}`;
const brand2Slug = `t14-h2-${suffix}`;
const mainSlug = (index: number) => `t14-tranh-${suffix}-${index}`;

let admin: SupabaseClient<Database>;
let categoryId = "";
let category2Id = "";
let brandId = "";
let brand2Id = "";
let mainIdByIndex = new Map<number, string>();

async function search(
  raw: Record<string, string | string[] | undefined>,
) {
  return loadSearchProducts(parseSearchParams(raw));
}

beforeAll(async () => {
  const env = localEnv();
  process.env.NEXT_PUBLIC_SUPABASE_URL = env.apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.anonKey;
  admin = createClient<Database>(env.apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false },
  });

  const categories = await admin
    .from("categories")
    .insert([
      { name: `Nhạc cụ dân tộc ${suffix}`, slug: categorySlug, sort_order: 999 },
      { name: `Phụ kiện ${suffix}`, slug: category2Slug, sort_order: 1000 },
    ])
    .select("id, slug");
  expect(categories.error).toBeNull();
  categoryId = categories.data!.find((row) => row.slug === categorySlug)!.id;
  category2Id = categories.data!.find((row) => row.slug === category2Slug)!.id;

  const brands = await admin
    .from("brands")
    .insert([
      { name: `Đàn Việt ${suffix}`, slug: brandSlug },
      { name: `Yamaha ${suffix}`, slug: brand2Slug },
    ])
    .select("id, slug");
  expect(brands.error).toBeNull();
  brandId = brands.data!.find((row) => row.slug === brandSlug)!.id;
  brand2Id = brands.data!.find((row) => row.slug === brand2Slug)!.id;

  // 26 sản phẩm đang bán: giá thấp nhất của biến thể đang bán là 100k, 200k, ..., 2,6 triệu.
  const main = await admin
    .from("products")
    .insert(
      Array.from({ length: mainCount }, (_, index) => ({
        category_id: categoryId,
        brand_id: brandId,
        name: `Đàn tranh ${suffix} ${index}`,
        slug: mainSlug(index),
        price: 9_900_000,
        status: "published" as const,
        created_at: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
      })),
    )
    .select("id, slug");
  expect(main.error).toBeNull();
  const idBySlug = new Map(main.data!.map((row) => [row.slug, row.id]));
  mainIdByIndex = new Map(
    Array.from({ length: mainCount }, (_, index) => [
      index,
      idBySlug.get(mainSlug(index))!,
    ]),
  );

  const variants = await admin.from("variants").insert([
    ...Array.from({ length: mainCount }, (_, index) => ({
      product_id: mainIdByIndex.get(index)!,
      name: "Bản chuẩn",
      sku: `T14-${suffix}-${index}`,
      price: (index + 1) * 100_000,
      stock: index % 2 === 1 ? 1 : 0,
      is_active: true,
    })),
    // Biến thể ẩn giá rẻ, còn hàng: không được tính vào giá hay lọc còn hàng.
    {
      product_id: mainIdByIndex.get(0)!,
      name: "Ẩn rẻ",
      sku: `T14-${suffix}-an-0`,
      price: 50_000,
      stock: 5,
      is_active: false,
    },
    {
      product_id: mainIdByIndex.get(mainCount - 1)!,
      name: "Ẩn rẻ",
      sku: `T14-${suffix}-an-cuoi`,
      price: 1,
      stock: 5,
      is_active: false,
    },
  ]);
  expect(variants.error).toBeNull();

  const hidden = await admin.from("products").insert([
    {
      category_id: categoryId,
      brand_id: brandId,
      name: `Đàn tranh ${suffix} nháp`,
      slug: `t14-nhap-${suffix}`,
      price: 100_000,
      status: "draft" as const,
    },
    {
      category_id: categoryId,
      brand_id: brandId,
      name: `Đàn tranh ${suffix} lưu trữ`,
      slug: `t14-luu-tru-${suffix}`,
      price: 100_000,
      status: "archived" as const,
    },
  ]);
  expect(hidden.error).toBeNull();

  const specials = await admin
    .from("products")
    .insert([
      {
        category_id: category2Id,
        brand_id: brand2Id,
        name: `Giảm 20%${suffix} đặc biệt`,
        slug: `t14-pct-${suffix}`,
        price: 9_000_000,
        status: "published" as const,
        created_at: new Date(Date.UTC(2026, 1, 1)).toISOString(),
      },
      {
        category_id: category2Id,
        brand_id: brand2Id,
        name: `Giá_${suffix} đặc biệt`,
        slug: `t14-gach-${suffix}`,
        price: 9_000_000,
        status: "published" as const,
        created_at: new Date(Date.UTC(2026, 1, 2)).toISOString(),
      },
      {
        category_id: category2Id,
        brand_id: brand2Id,
        name: `Có\\${suffix} sao`,
        slug: `t14-xuyec-${suffix}`,
        price: 9_000_000,
        status: "published" as const,
        created_at: new Date(Date.UTC(2026, 1, 3)).toISOString(),
      },
      {
        category_id: category2Id,
        brand_id: brand2Id,
        name: `Phụ kiện không biến thể ${suffix}`,
        slug: `t14-trong-${suffix}`,
        price: 300_000,
        status: "published" as const,
        created_at: new Date(Date.UTC(2026, 1, 4)).toISOString(),
      },
    ])
    .select("id, slug");
  expect(specials.error).toBeNull();
  const specialId = (slug: string) =>
    specials.data!.find((row) => row.slug === slug)!.id;

  const specialVariants = await admin.from("variants").insert([
    {
      product_id: specialId(`t14-pct-${suffix}`),
      name: "A",
      sku: `T14-${suffix}-pct`,
      price: 500_000,
      stock: 0,
      is_active: true,
    },
    {
      product_id: specialId(`t14-gach-${suffix}`),
      name: "A",
      sku: `T14-${suffix}-gach`,
      price: 600_000,
      stock: 2,
      is_active: true,
    },
    {
      product_id: specialId(`t14-xuyec-${suffix}`),
      name: "A",
      sku: `T14-${suffix}-xuyec`,
      price: 700_000,
      stock: 1,
      is_active: true,
    },
  ]);
  expect(specialVariants.error).toBeNull();
});

afterAll(async () => {
  if (!admin) return;
  await admin
    .from("products")
    .delete()
    .in("category_id", [categoryId, category2Id].filter(Boolean));
  await admin.from("brands").delete().in("slug", [brandSlug, brand2Slug]);
  await admin
    .from("categories")
    .delete()
    .in("slug", [categorySlug, category2Slug]);
});

describe("tìm sản phẩm theo tên, hãng, danh mục", () => {
  it("có dấu, không dấu, chữ hoa và chữ đ đều ra cùng kết quả", async () => {
    const queries = [
      `dan tranh ${suffix}`,
      `DAN TRANH ${suffix.toUpperCase()}`,
      `đàn tranh ${suffix}`,
      `ĐÀN TRANH ${suffix.toUpperCase()}`,
    ];

    for (const q of queries) {
      const result = await search({ q });
      expect(result.total).toBe(mainCount);
      expect(result.page).toBe(1);
      expect(result.totalPages).toBe(2);
      expect(result.items).toHaveLength(PRODUCTS_PAGE_SIZE);
      expect(result.items[0].slug).toBe(mainSlug(mainCount - 1));
    }
  });

  it("tìm theo tên hãng và tên danh mục, không cần dấu", async () => {
    expect((await search({ q: `dan viet ${suffix}` })).total).toBe(mainCount);
    expect(
      (await search({ q: `NHAC CU DAN TOC ${suffix}` })).total,
    ).toBe(mainCount);
  });

  it("không lộ bản nháp và bản lưu trữ cho khách", async () => {
    expect((await search({ q: `nhap ${suffix}` })).total).toBe(0);
    expect((await search({ q: `luu tru ${suffix}` })).total).toBe(0);

    const all = await search({ "danh-muc": categorySlug });
    expect(all.total).toBe(mainCount);
    expect(all.items.map((item) => item.name).join(" ")).not.toContain("nháp");
  });
});

describe("lọc và sắp xếp sản phẩm", () => {
  it("lọc theo danh mục và hãng", async () => {
    expect((await search({ "danh-muc": categorySlug })).total).toBe(mainCount);
    expect((await search({ hang: brandSlug })).total).toBe(mainCount);
    expect((await search({ "danh-muc": category2Slug })).total).toBe(4);
    expect((await search({ hang: brand2Slug })).total).toBe(4);
    expect(
      (await search({ "danh-muc": categorySlug, hang: brand2Slug })).total,
    ).toBe(0);
    expect(
      (await search({ "danh-muc": `khong-co-${suffix}` })).total,
    ).toBe(0);
  });

  it("lọc giá theo giá thấp nhất của biến thể đang bán, kể cả khi giá ngược", async () => {
    const range = await search({
      "danh-muc": categorySlug,
      "gia-tu": "500000",
      "gia-den": "1200000",
      "sap-xep": "gia-tang",
    });
    expect(range.total).toBe(8);
    expect(range.items.map((item) => item.name)).toEqual(
      Array.from(
        { length: 8 },
        (_, index) => `Đàn tranh ${suffix} ${index + 4}`,
      ),
    );
    expect(range.items[0].price).toBe(500_000);

    const reversed = await search({
      "danh-muc": categorySlug,
      "gia-tu": "1200000",
      "gia-den": "500000",
      "sap-xep": "gia-tang",
    });
    expect(reversed.total).toBe(8);
    expect(reversed.items.map((item) => item.slug)).toEqual(
      range.items.map((item) => item.slug),
    );

    // Giá trên thẻ và giá lọc lấy biến thể đang bán (100k), bỏ qua biến thể ẩn 50k và giá gốc 9,9 triệu.
    const low = await search({
      "danh-muc": categorySlug,
      "gia-tu": "75000",
      "gia-den": "150000",
    });
    expect(low.total).toBe(1);
    expect(low.items[0]).toMatchObject({
      slug: mainSlug(0),
      price: 100_000,
      priceVaries: false,
      soldOut: true,
    });
  });

  it("sắp xếp mới nhất, giá tăng, giá giảm theo giá thấp nhất biến thể đang bán", async () => {
    const newest = await search({ "danh-muc": categorySlug });
    expect(newest.totalPages).toBe(2);
    expect(newest.items).toHaveLength(PRODUCTS_PAGE_SIZE);
    expect(newest.items[0]).toMatchObject({
      slug: mainSlug(mainCount - 1),
      price: 2_600_000,
    });

    const asc = await search({
      "danh-muc": categorySlug,
      "sap-xep": "gia-tang",
    });
    expect(asc.items[0]).toMatchObject({ slug: mainSlug(0), price: 100_000 });
    expect(asc.items[1].price).toBe(200_000);

    const ascPage2 = await search({
      "danh-muc": categorySlug,
      "sap-xep": "gia-tang",
      trang: "2",
    });
    expect(ascPage2.items.map((item) => item.price)).toEqual([
      2_500_000, 2_600_000,
    ]);
    expect(ascPage2.items[1].slug).toBe(mainSlug(mainCount - 1));

    const desc = await search({
      "danh-muc": categorySlug,
      "sap-xep": "gia-giam",
    });
    expect(desc.items[0]).toMatchObject({
      slug: mainSlug(mainCount - 1),
      price: 2_600_000,
    });
    expect(desc.items[1].price).toBe(2_500_000);
    expect(desc.items).toHaveLength(PRODUCTS_PAGE_SIZE);
  });

  it("chỉ còn hàng: có biến thể đang bán với tồn lớn hơn 0", async () => {
    const inStock = await search({
      "danh-muc": categorySlug,
      "con-hang": "1",
      "sap-xep": "gia-tang",
    });
    expect(inStock.total).toBe(13);
    expect(inStock.items.map((item) => item.price)).toEqual(
      Array.from({ length: 13 }, (_, index) => (index + 1) * 200_000),
    );
    expect(inStock.items.every((item) => item.soldOut === false)).toBe(true);
    expect(inStock.items.some((item) => item.slug === mainSlug(0))).toBe(false);

    const all = await search({
      "danh-muc": categorySlug,
      "sap-xep": "gia-tang",
    });
    expect(all.items.find((item) => item.slug === mainSlug(0))?.soldOut).toBe(
      true,
    );

    const c2 = await search({
      "danh-muc": category2Slug,
      "con-hang": "1",
    });
    expect(c2.total).toBe(2);
    expect(c2.items.map((item) => item.slug).sort()).toEqual(
      [`t14-gach-${suffix}`, `t14-xuyec-${suffix}`].sort(),
    );
  });

  it("trang vượt quá trang cuối thì về trang 1", async () => {
    const first = await search({ "danh-muc": categorySlug });
    const over = await search({ "danh-muc": categorySlug, trang: "999" });
    expect(over.page).toBe(1);
    expect(over.totalPages).toBe(2);
    expect(over.items.map((item) => item.slug)).toEqual(
      first.items.map((item) => item.slug),
    );

    const second = await search({ "danh-muc": categorySlug, trang: "2" });
    expect(second.page).toBe(2);
    expect(second.items.map((item) => item.slug)).toEqual([
      mainSlug(1),
      mainSlug(0),
    ]);
  });

  it("ký tự %, _ và \\ được coi là chữ thường", async () => {
    const percent = await search({ q: `%${suffix}` });
    expect(percent.total).toBe(1);
    expect(percent.items[0]).toMatchObject({
      slug: `t14-pct-${suffix}`,
      name: `Giảm 20%${suffix} đặc biệt`,
      price: 500_000,
    });

    const underscore = await search({ q: `_${suffix}` });
    expect(underscore.total).toBe(1);
    expect(underscore.items[0].slug).toBe(`t14-gach-${suffix}`);

    const backslash = await search({ q: `\\${suffix}` });
    expect(backslash.total).toBe(1);
    expect(backslash.items[0].slug).toBe(`t14-xuyec-${suffix}`);
  });

  it("đọc danh sách hãng cho bộ lọc", async () => {
    const brands = await loadBrands();
    expect(brands).toContainEqual({
      name: `Đàn Việt ${suffix}`,
      slug: brandSlug,
    });
    expect(brands).toContainEqual({
      name: `Yamaha ${suffix}`,
      slug: brand2Slug,
    });
  });
});

describe("cập nhật chữ tìm khi đổi tên", () => {
  it("đổi tên sản phẩm, hãng, danh mục thì tìm theo tên mới ra", async () => {
    const productUpdate = await admin
      .from("products")
      .update({ name: `Đàn bầu ${suffix} mới` })
      .eq("id", mainIdByIndex.get(0)!);
    expect(productUpdate.error).toBeNull();
    expect((await search({ q: `dan bau ${suffix}` })).total).toBe(1);
    expect((await search({ q: `dan tranh ${suffix}` })).total).toBe(
      mainCount - 1,
    );

    const brandUpdate = await admin
      .from("brands")
      .update({ name: `Thương hiệu mới ${suffix}` })
      .eq("id", brandId);
    expect(brandUpdate.error).toBeNull();
    expect(
      (await search({ q: `dan viet ${suffix}`, hang: brandSlug })).total,
    ).toBe(0);
    expect(
      (
        await search({
          q: `thuong hieu moi ${suffix}`,
          hang: brandSlug,
        })
      ).total,
    ).toBe(mainCount);

    expect(
      (await search({ q: `phu kien ${suffix}`, "danh-muc": category2Slug }))
        .total,
    ).toBe(4);
    const categoryUpdate = await admin
      .from("categories")
      .update({ name: `Danh mục mới ${suffix}` })
      .eq("id", category2Id);
    expect(categoryUpdate.error).toBeNull();
    expect(
      (await search({ q: `danh muc moi ${suffix}`, "danh-muc": category2Slug }))
        .total,
    ).toBe(4);
    expect(
      (await search({ q: `phu kien ${suffix}`, "danh-muc": category2Slug }))
        .total,
    ).toBe(1);
  });
});
