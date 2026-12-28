import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { DEMO_ORDERS } from "@/lib/shop";

const admin = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } },
);

const suffix = randomUUID().slice(0, 8);
const name = `Đàn mẫu ${suffix}`;
let categoryId = "";
let productId = "";
let variantId = "";

test.beforeAll(async () => {
  const category = await admin
    .from("categories")
    .insert({ name: "Test đặt thử", slug: `thu-${suffix}` })
    .select("id")
    .single();
  if (category.error) throw category.error;
  categoryId = category.data.id;

  const product = await admin
    .from("products")
    .insert({
      category_id: categoryId,
      name,
      slug: `thu-${suffix}`,
      price: 250_000,
      status: "published",
      ship_size: "nho",
      is_sample: true,
    })
    .select("id")
    .single();
  if (product.error) throw product.error;
  productId = product.data.id;

  const variant = await admin
    .from("variants")
    .insert({
      product_id: productId,
      name: "Mặc định",
      sku: `THU-${suffix}`,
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

test("khách chưa đăng nhập đặt thử hàng mẫu", async ({ page }) => {
  test.skip(!DEMO_ORDERS, "Chế độ dùng thử đang tắt");
  const phone = `09${randomInt(10_000_000, 99_999_999)}`;
  await page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`,
  });

  await page.goto(`/san-pham/thu-${suffix}`);
  await expect(page.getByText(/Bạn đặt thử được/)).toBeVisible();
  await page.getByRole("button", { name: "Thêm vào giỏ" }).click();
  await page.getByRole("main").getByRole("link", { name: /giỏ hàng/i }).click();
  await page.getByRole("link", { name: "Đặt hàng", exact: true }).click();

  await expect(page.getByText("Đây là đơn thử.")).toBeVisible();
  await expect(page.getByLabel(/Email/)).toHaveCount(0);
  await page.getByLabel("Họ và tên").fill("Khách Thử");
  await page.getByLabel("Số điện thoại").fill(phone);
  await page.getByLabel("Địa chỉ nhận hàng").fill("12 Đường Thử, Phường Thử, TP.HCM");
  await page.getByRole("button", { name: "Đặt thử", exact: true }).click();

  await expect(page).toHaveURL(/\/don-hang\/[0-9a-f-]{36}$/);
  const orderUrl = page.url();
  await expect(page.getByText("Đây là đơn thử.")).toBeVisible();
  const heading = await page.getByRole("heading", { level: 1 }).innerText();
  const code = heading.replace("Đơn ", "");

  const { data: order } = await admin
    .from("orders")
    .select("is_demo, payment_method, recipient_phone")
    .eq("code", code)
    .single();
  expect(order).toEqual({
    is_demo: true,
    payment_method: "cod",
    recipient_phone: phone,
  });

  await page.getByRole("main").getByRole("link", { name: "tra cứu" }).click();
  await page.getByLabel("Mã đơn").fill(code);
  await page.getByLabel("Số điện thoại lúc đặt").fill(phone);
  await page.getByRole("button", { name: "Tra cứu" }).click();
  await expect(page).toHaveURL(orderUrl);
});
