import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const admin = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);

const suffix = randomUUID().slice(0, 8);
const name = `Sáo trúc đỏ ${suffix}`;
let categoryId = "";
let productId = "";
let variantId = "";

test.beforeAll(async () => {
  const category = await admin
    .from("categories")
    .insert({ name: "Test luồng mua", slug: `e2e-${suffix}` })
    .select("id")
    .single();
  if (category.error) throw category.error;
  categoryId = category.data.id;

  const product = await admin
    .from("products")
    .insert({
      category_id: categoryId,
      name,
      slug: `e2e-${suffix}`,
      price: 250_000,
      status: "published",
      ship_size: "nho",
    })
    .select("id")
    .single();
  if (product.error) throw product.error;
  productId = product.data.id;

  const variant = await admin
    .from("variants")
    .insert({
      product_id: productId,
      name: "Tông Đô",
      sku: `E2E-${suffix}`,
      price: 250_000,
      stock: 5,
    })
    .select("id")
    .single();
  if (variant.error) throw variant.error;
  variantId = variant.data.id;
});

test.afterAll(async () => {
  const { data } = await admin
    .from("order_items")
    .select("order_id")
    .eq("variant_id", variantId);
  const orderIds = (data ?? []).map((item) => item.order_id);
  await admin.from("stock_moves").delete().eq("variant_id", variantId);
  await admin.from("order_items").delete().in("order_id", orderIds);
  await admin.from("orders").delete().in("id", orderIds);
  await admin.from("products").delete().eq("id", productId);
  await admin.from("categories").delete().eq("id", categoryId);
});

test("tìm hàng, bỏ giỏ, đặt COD rồi tra lại đơn", async ({ page }) => {
  // Mỗi lần chạy một IP và số điện thoại riêng, để không đụng giới hạn đặt hàng.
  const phone = `09${randomInt(10_000_000, 99_999_999)}`;
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`,
  });

  await page.goto("/tim-kiem");
  await page.locator("#tim-kiem-q").fill(`sao truc do ${suffix}`);
  await page.locator("#tim-kiem-q").press("Enter");
  await page.getByRole("link", { name }).click();

  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await page.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await page.getByRole("main").getByRole("link", { name: /giỏ hàng/i }).click();

  await expect(page).toHaveURL(/\/gio-hang$/);
  await page.getByRole("button", { name: "Thêm một" }).click();
  await page.getByRole("link", { name: "Đặt hàng", exact: true }).click();

  await page.getByLabel("Họ và tên").fill("Khách Thử");
  await page.getByLabel("Số điện thoại").fill(phone);
  await page.getByLabel("Địa chỉ nhận hàng").fill("12 Đường Thử, Phường Thử, TP.HCM");
  await expect(page.getByText("525.000")).toBeVisible();
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();

  await expect(page).toHaveURL(/\/don-hang\/[0-9a-f-]{36}$/);
  const orderUrl = page.url();
  const heading = await page.getByRole("heading", { level: 1 }).innerText();
  const code = heading.replace("Đơn ", "");

  const { data: order } = await admin
    .from("orders")
    .select("status, payment_method, total, shipping_fee, recipient_phone")
    .eq("code", code)
    .single();
  expect(order).toEqual({
    status: "da_xac_nhan",
    payment_method: "cod",
    total: 525_000,
    shipping_fee: 25_000,
    recipient_phone: phone,
  });

  await page.getByRole("main").getByRole("link", { name: "tra cứu" }).click();
  await page.getByLabel("Mã đơn").fill(code);
  await page.getByLabel("Số điện thoại lúc đặt").fill(phone);
  await page.getByRole("button", { name: "Tra cứu" }).click();
  await expect(page).toHaveURL(orderUrl);

  await page.goto("/gio-hang");
  await expect(page.getByText(/đang trống|chưa có/i).first()).toBeVisible();
});
