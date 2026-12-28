import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { placeOrder } from "@/lib/orders";

type Status = Database["public"]["Enums"]["order_status"];

let admin: SupabaseClient<Database>;
let anon: SupabaseClient<Database>;
let staffId = "";
let categoryId = "";
const suffix = randomUUID().slice(0, 8);
const productIds: string[] = [];
const variantIds: string[] = [];

beforeAll(async () => {
  if (!process.env.API_URL) {
    const output = execSync("npx supabase status -o env", { encoding: "utf8" });
    for (const [, key, value] of output.matchAll(/^([A-Z0-9_]+)=(.*?)\r?$/gm)) {
      process.env[key] ??= value;
    }
  }
  const read = (key: string) => process.env[key]!.replace(/^"|"$/g, "");
  process.env.NEXT_PUBLIC_SUPABASE_URL = read("API_URL");
  process.env.SUPABASE_SERVICE_ROLE_KEY = read("SERVICE_ROLE_KEY");
  const options = { auth: { persistSession: false } };
  admin = createClient(read("API_URL"), read("SERVICE_ROLE_KEY"), options);
  anon = createClient(read("API_URL"), read("ANON_KEY"), options);

  const user = await admin.auth.admin.createUser({
    email: `dung-thu-${suffix}@example.com`,
    password: randomUUID(),
    email_confirm: true,
  });
  staffId = user.data.user!.id;
  await admin.from("profiles").update({ role: "nhan_vien" }).eq("id", staffId);
  const category = await admin
    .from("categories")
    .insert({ name: "Dùng thử", slug: `dung-thu-${suffix}` })
    .select("id")
    .single();
  categoryId = category.data!.id;
});

afterAll(async () => {
  const { data } = await admin
    .from("order_items")
    .select("order_id")
    .in("variant_id", variantIds);
  const orderIds = [...new Set((data ?? []).map((item) => item.order_id))];
  await admin.from("return_requests").delete().in("order_id", orderIds);
  await admin.from("payments").delete().in("order_id", orderIds);
  await admin.from("stock_moves").delete().in("variant_id", variantIds);
  await admin.from("order_events").delete().in("order_id", orderIds);
  await admin.from("order_items").delete().in("order_id", orderIds);
  await admin.from("orders").delete().in("id", orderIds);
  await admin.from("products").delete().in("id", productIds);
  await admin.from("categories").delete().eq("id", categoryId);
  await admin.auth.admin.deleteUser(staffId);
});

async function createVariant(isSample: boolean, stock: number) {
  const key = randomUUID().slice(0, 8);
  const product = await admin
    .from("products")
    .insert({
      category_id: categoryId,
      name: `Dùng thử ${key}`,
      slug: `dung-thu-${key}`,
      price: 100_000,
      status: "published",
      is_sample: isSample,
    })
    .select("id")
    .single();
  productIds.push(product.data!.id);
  const variant = await admin
    .from("variants")
    .insert({
      product_id: product.data!.id,
      name: "Một cỡ",
      sku: `DT-${key}`,
      price: 100_000,
      stock,
    })
    .select("id")
    .single();
  variantIds.push(variant.data!.id);
  return variant.data!.id;
}

function place(variants: string[], quantity = 1, paymentMethod: "cod" | "chuyen_khoan" = "cod") {
  return placeOrder({
    idempotencyKey: randomUUID(),
    paymentMethod,
    items: variants.map((variantId) => ({ variantId, quantity })),
    recipient: {
      name: "Khách Thử",
      phone: "0900000000",
      email: null,
      delivery: "hcm",
      address: "1 Đường Thử",
      note: "Ghi chú",
    },
    shippingFee: 0,
    expectedTotal: variants.length * quantity * 100_000,
    allowSample: true,
  });
}

async function createOrder(variantId: string, ageDays: number, path: Status[] = []) {
  const placed = await place([variantId], 2);
  if (!placed.ok) throw new Error(placed.reason);
  let from: Status = "da_xac_nhan";
  for (const to of path) {
    const { error } = await admin.rpc("change_order_status", {
      p_order_id: placed.id,
      p_from: from,
      p_to: to,
      p_note: "Thử",
      p_staff: staffId,
    });
    expect(error).toBeNull();
    from = to;
  }
  const created_at = new Date(Date.now() - ageDays * 86_400_000).toISOString();
  await admin.from("orders").update({ created_at }).eq("id", placed.id);
  return placed.id;
}

const readOrder = async (id: string) =>
  (
    await admin
      .from("orders")
      .select("is_demo, recipient_name, recipient_phone, address, note")
      .eq("id", id)
      .maybeSingle()
  ).data;
const readStock = async (id: string) =>
  (await admin.from("variants").select("stock, reserved").eq("id", id).single()).data;

describe("đặt thử", () => {
  it("đơn toàn hàng mẫu là đơn thử, đơn hàng thật thì không", async () => {
    const [sample, real] = [await createVariant(true, 5), await createVariant(false, 5)];
    const trial = await place([sample]);
    const normal = await place([real]);
    if (!trial.ok || !normal.ok) throw new Error("Không tạo được đơn");
    expect((await readOrder(trial.id))?.is_demo).toBe(true);
    expect((await readOrder(normal.id))?.is_demo).toBe(false);
  });

  it("không cho đặt chung hàng mẫu với hàng thật, không trừ tồn", async () => {
    const [sample, real] = [await createVariant(true, 5), await createVariant(false, 5)];
    expect(await place([sample, real])).toEqual({ ok: false, reason: "mixed" });
    expect(await readStock(real)).toEqual({ stock: 5, reserved: 0 });
  });
});

describe("delete_demo_orders", () => {
  it("chỉ xóa đơn thử quá 7 ngày và trả hàng đúng ở mọi trạng thái", async () => {
    const sample = await createVariant(true, 20);
    const real = await createVariant(false, 20);
    const old = [
      await createOrder(sample, 8),
      await createOrder(sample, 8, ["dang_dong_goi"]),
      await createOrder(sample, 8, ["dang_dong_goi", "dang_giao"]),
      await createOrder(sample, 8, ["dang_dong_goi", "dang_giao", "hoan_tat"]),
      await createOrder(sample, 8, ["da_huy"]),
    ];
    const recent = await createOrder(sample, 6);
    const realOrder = await createOrder(real, 30);
    expect(await readStock(sample)).toEqual({ stock: 10, reserved: 6 });

    const { error } = await admin.rpc("delete_demo_orders", {});
    expect(error).toBeNull();

    for (const id of old) expect(await readOrder(id)).toBeNull();
    expect((await readOrder(recent))?.recipient_phone).toBe("0900000000");
    expect((await readOrder(realOrder))?.recipient_phone).toBe("0900000000");
    expect(await readStock(sample)).toEqual({ stock: 18, reserved: 2 });
    expect(await readStock(real)).toEqual({ stock: 18, reserved: 2 });

    await admin.rpc("delete_demo_orders", {});
    expect(await readStock(sample)).toEqual({ stock: 18, reserved: 2 });
  });

  it("đơn đã có tiền chuyển vào thì giữ nguyên", async () => {
    const sample = await createVariant(true, 5);
    const id = await createOrder(sample, 8);
    const payment = await admin.from("payments").insert({
      order_id: id,
      reference: `DT-${randomUUID()}`,
      amount: 200_000,
      paid_at: new Date().toISOString(),
    });
    expect(payment.error).toBeNull();

    await admin.rpc("delete_demo_orders", {});
    expect((await readOrder(id))?.recipient_phone).toBe("0900000000");
    expect(await readStock(sample)).toEqual({ stock: 3, reserved: 2 });
  });

  it("đơn có yêu cầu đổi trả thì giữ đơn nhưng xóa thông tin người nhận", async () => {
    const sample = await createVariant(true, 5);
    const id = await createOrder(sample, 8, ["dang_dong_goi", "dang_giao", "hoan_tat"]);
    const request = await admin
      .from("return_requests")
      .insert({ order_id: id, reason: "doi_y", description: "Thử" });
    expect(request.error).toBeNull();

    await admin.rpc("delete_demo_orders", {});
    expect(await readOrder(id)).toEqual({
      is_demo: true,
      recipient_name: "Đã xóa",
      recipient_phone: "Đã xóa",
      address: "Đã xóa",
      note: null,
    });
  });

  it("khách không gọi được", async () => {
    const { error } = await anon.rpc("delete_demo_orders", {});
    expect(error?.code).toBe("42501");
  });
});
