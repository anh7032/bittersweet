import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCartVariantsAction } from "@/app/gio-hang/actions";
import type { Database } from "@/lib/database.types";
import {
  loadCategories,
  loadCategory,
  loadCategoryProducts,
  loadNewestProducts,
  loadRelatedProducts,
  loadProduct,
  PRODUCTS_PAGE_SIZE,
} from "@/lib/products";
import { loadSuggestions } from "@/lib/suggest";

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
const slug = `trang-danh-muc-${suffix}`;
let admin: SupabaseClient<Database>;
let categoryId = "";

beforeAll(async () => {
  const env = localEnv();
  process.env.NEXT_PUBLIC_SUPABASE_URL = env.apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.anonKey;
  admin = createClient<Database>(env.apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false },
  });

  const category = await admin
    .from("categories")
    .insert({ name: "Danh mục thử", slug, sort_order: 999 })
    .select("id")
    .single();
  expect(category.error).toBeNull();
  categoryId = category.data!.id;

  // 25 sản phẩm đang bán (hai trang) và 1 bản nháp.
  const products = await admin
    .from("products")
    .insert(
      Array.from({ length: PRODUCTS_PAGE_SIZE + 2 }, (_, index) => ({
        category_id: categoryId,
        name: `Món ${index}`,
        slug: `mon-${index}-${suffix}`,
        price: 1_000_000,
        status: index === 0 ? ("draft" as const) : ("published" as const),
        created_at: new Date(Date.UTC(2026, 0, 1 + index)).toISOString(),
      })),
    )
    .select("id, name");
  expect(products.error).toBeNull();
  const newest = products.data!.find(
    (product) => product.name === `Món ${PRODUCTS_PAGE_SIZE + 1}`,
  )!;

  const variants = await admin.from("variants").insert([
    { product_id: newest.id, name: "A", sku: `A-${suffix}`, price: 900_000, stock: 1, is_active: true },
    { product_id: newest.id, name: "Ẩn", sku: `B-${suffix}`, price: 100_000, stock: 5, is_active: false },
  ]);
  expect(variants.error).toBeNull();

  const credit = { source_url: "https://example.com", author: "Thử", license: "CC0" };
  const media = await admin.from("media").insert([
    { product_id: newest.id, url: "https://example.com/2.jpg", alt: "Ảnh hai", sort_order: 2, kind: "image", ...credit },
    { product_id: newest.id, url: "https://example.com/1.jpg", alt: "Ảnh một", sort_order: 1, kind: "image", ...credit },
    { product_id: newest.id, url: "https://example.com/0.mp3", alt: "Tiếng", sort_order: 0, kind: "audio", ...credit },
  ]);
  expect(media.error).toBeNull();
});

afterAll(async () => {
  if (!categoryId) return;
  await admin.from("products").delete().eq("category_id", categoryId);
  await admin.from("categories").delete().eq("id", categoryId);
});

describe("trang chủ", () => {
  it("hàng mới chỉ gồm sản phẩm đang bán, mỗi danh mục một món mới nhất trước", async () => {
    const newest = await loadNewestProducts(8);
    const { data } = await admin
      .from("products")
      .select("slug, category_id, categories(sort_order)")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .order("id");
    const firsts = data!
      .filter((row, i) => data!.findIndex((x) => x.category_id === row.category_id) === i)
      .sort((a, b) => a.categories!.sort_order - b.categories!.sort_order);

    expect(newest).toHaveLength(8);
    expect(newest.slice(0, firsts.length).map((item) => item.slug)).toEqual(
      firsts.slice(0, 8).map((row) => row.slug),
    );
    const published = new Set(data!.map((row) => row.slug));
    expect(newest.every((item) => published.has(item.slug))).toBe(true);
  });
});

describe("trang danh mục", () => {
  it("đủ 7 danh mục của tiệm theo đúng thứ tự, đếm sản phẩm đang bán", async () => {
    const categories = await loadCategories();
    const shop = [
      "guitar-ukulele",
      "phim",
      "trong-go",
      "violin-day-keo",
      "ken-sao",
      "nhac-cu-dan-toc",
      "phu-kien",
    ];
    expect(
      categories.map((item) => item.slug).filter((item) => shop.includes(item)),
    ).toEqual(shop);
    expect(categories.find((item) => item.slug === slug)).toMatchObject({
      productCount: PRODUCTS_PAGE_SIZE + 1,
      image: { alt: "Ảnh một" },
    });
  });

  it("danh mục sai trả null", async () => {
    expect(await loadCategory("khong-co")).toBeNull();
    expect((await loadCategory(slug))?.id).toBe(categoryId);
  });

  it("phân trang, bỏ bản nháp, biến thể ẩn và file âm thanh", async () => {
    const first = await loadCategoryProducts(categoryId, 1);
    expect(first).toMatchObject({
      total: PRODUCTS_PAGE_SIZE + 1,
      page: 1,
      totalPages: 2,
    });
    expect(first.items).toHaveLength(PRODUCTS_PAGE_SIZE);
    expect(first.items[0]).toMatchObject({
      price: 900_000,
      priceVaries: false,
      soldOut: false,
      image: { alt: "Ảnh một" },
    });
    expect(first.items[1].soldOut).toBe(true);

    const second = await loadCategoryProducts(categoryId, 2);
    expect(second.items.map((item) => item.name)).toEqual(["Món 1"]);
  });

  it("đọc chi tiết sản phẩm đang bán, không lộ bản nháp và biến thể ẩn", async () => {
    const product = await loadProduct(`mon-${PRODUCTS_PAGE_SIZE + 1}-${suffix}`);
    expect(product).toMatchObject({
      category: { slug },
      variants: [{ sku: `A-${suffix}`, stock: 1 }],
      images: [{ alt: "Ảnh một", license: "CC0" }, { alt: "Ảnh hai" }],
      sounds: [{ alt: "Tiếng", kind: "audio" }],
    });
    expect(product?.variants).toHaveLength(1);
    expect(await loadProduct(`mon-0-${suffix}`)).toBeNull();
    expect(await loadProduct("khong-co")).toBeNull();
  });

  it("trang vượt quá trang cuối về trang 1, danh mục trống không lỗi", async () => {
    expect((await loadCategoryProducts(categoryId, 50)).page).toBe(1);
    expect(await loadCategoryProducts(randomUUID(), 3)).toMatchObject({
      total: 0,
      items: [],
    });
  });
});

describe("giỏ hàng", () => {
  it("trả giá và tồn thật, không trả phiên bản ẩn, bản nháp hay mã lạ", async () => {
    const { data } = await admin
      .from("variants")
      .select("id, name")
      .in("sku", [`A-${suffix}`, `B-${suffix}`]);
    const draft = await admin
      .from("products")
      .select("id")
      .eq("slug", `mon-0-${suffix}`)
      .single();
    const draftVariant = await admin
      .from("variants")
      .insert({ product_id: draft.data!.id, name: "Nháp", sku: `N-${suffix}`, price: 1, stock: 1, is_active: true })
      .select("id")
      .single();
    expect(draftVariant.error).toBeNull();

    const result = await loadCartVariantsAction([
      ...data!.map((variant) => variant.id),
      draftVariant.data!.id,
      randomUUID(),
    ]);
    expect(result).toEqual([
      {
        id: data!.find((variant) => variant.name === "A")!.id,
        name: "A",
        price: 900_000,
        stock: 1,
        productName: `Món ${PRODUCTS_PAGE_SIZE + 1}`,
        productSlug: `mon-${PRODUCTS_PAGE_SIZE + 1}-${suffix}`,
        image: { url: "https://example.com/1.jpg", alt: "Ảnh một" },
        shipSize: "cong_kenh",
        isSample: false,
      },
    ]);
  });

  it("từ chối dữ liệu lạ thay vì hỏi database", async () => {
    expect(await loadCartVariantsAction([])).toEqual([]);
    for (const bad of [null, "x", ["x"], [1], Array.from({ length: 51 }, () => randomUUID())]) {
      expect(await loadCartVariantsAction(bad)).toBeNull();
    }
  });
});

describe("gợi ý nhạc cụ đầu tiên", () => {
  it("chỉ ra món còn hàng, vừa tiền, đúng loại; không ra hộp đàn hay bản nháp", async () => {
    const { data: category } = await admin
      .from("categories")
      .select("id")
      .eq("slug", "guitar-ukulele")
      .single();
    // Giá rất thấp để chắc chắn đứng trước hàng khác đang có trong database thử.
    const rows = [
      { name: "Hộp đàn ukulele", price: 1_000, stock: 9 },
      { name: "Ukulele hết hàng", price: 2_000, stock: 0 },
      { name: "Ukulele bản nháp", price: 3_000, stock: 9, status: "draft" as const },
      { name: "Đàn Ukulele đúng món", price: 4_000, stock: 9 },
    ].map((row, index) => ({ ...row, slug: `goi-y-${index}-${suffix}` }));
    const slugs = rows.map((row) => row.slug);

    try {
      const { data: products, error } = await admin
        .from("products")
        .insert(
          rows.map(({ name, price, slug, status }) => ({
            category_id: category!.id,
            name,
            price,
            slug,
            status: status ?? ("published" as const),
          })),
        )
        .select("id, slug");
      expect(error).toBeNull();
      const variants = await admin.from("variants").insert(
        rows.flatMap((row) => {
          const product_id = products!.find((item) => item.slug === row.slug)!.id;
          return [
            { product_id, name: "Thường", sku: `${row.slug}-a`, price: row.price, stock: row.stock },
            { product_id, name: "Đặc biệt", sku: `${row.slug}-b`, price: 90_000_000, stock: row.stock },
          ];
        }),
      );
      expect(variants.error).toBeNull();

      const found = await loadSuggestions({
        thich: "dem-hat",
        tuoi: "duoi-8",
        o: "can-ho",
        tien: "1",
        "muc-tieu": "nhanh",
      });
      expect(found.length).toBeLessThanOrEqual(3);
      expect(found[0]).toMatchObject({
        kind: "Ukulele",
        product: { slug: slugs[3], price: 4_000, priceVaries: false, soldOut: false },
      });
      expect(found.every((item) => item.product.price <= 1_000_000)).toBe(true);
    } finally {
      await admin.from("products").delete().in("slug", slugs);
    }
  });
});

describe("món cùng loại", () => {
  it("chỉ lấy hàng đang bán cùng danh mục, đúng loại, giá gần nhất, bỏ chính nó", async () => {
    const rows = [10, 20, 30, 40, 55, 60].map((price) => ({
      category_id: categoryId,
      name: `Loại ${price}`,
      slug: `loai-${price}-${suffix}`,
      price: price * 1000,
      specs: { Loại: "Thử loại" },
      status: price === 40 ? ("draft" as const) : ("published" as const),
    }));
    expect((await admin.from("products").insert(rows)).error).toBeNull();

    const related = await loadRelatedProducts({
      slug: `loai-30-${suffix}`,
      price: 30_000,
      category: { name: "Danh mục thử", slug },
      specs: [["Loại", "Thử loại"]],
    });
    expect(related.map((item) => item.price)).toEqual([20_000, 10_000, 55_000, 60_000]);
  });
});
