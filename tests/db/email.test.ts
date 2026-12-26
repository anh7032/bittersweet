import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Database } from "@/lib/database.types";
import { sendOrderConfirmation } from "@/lib/email";
import { placeOrder } from "@/lib/orders";

const PHONE = "0901234567";
const ADDRESS = "12 Đường Bí Mật, Phường Thử";
const EMAIL = "khach@vidu.test";
const suffix = randomUUID().slice(0, 8);
const realFetch = globalThis.fetch;

let admin: SupabaseClient<Database>;
let productId = "";
let variantId = "";
const orderIds: string[] = [];
let sent: { key: string; body: { to: string; from: string; html: string; text: string } }[] = [];
/** Mã trả lời lần lượt của Resend giả, hết danh sách thì 200. */
let replies: number[] = [];

async function order(
  email: string | null = EMAIL,
  paymentMethod: "cod" | "chuyen_khoan" = "cod",
): Promise<string> {
  const result = await placeOrder({
    idempotencyKey: randomUUID(),
    paymentMethod,
    items: [{ variantId, quantity: 1 }],
    recipient: {
      name: "Tên Người Nhận",
      phone: PHONE,
      email,
      delivery: "hcm",
      address: ADDRESS,
      note: null,
    },
    shippingFee: 25_000,
    expectedTotal: 525_000,
    allowSample: false,
  });
  if (!result.ok) throw new Error(result.reason);
  orderIds.push(result.id);
  return result.id;
}

async function sentAt(id: string) {
  const { data, error } = await admin
    .from("orders")
    .select("confirmation_sent_at, status")
    .eq("id", id)
    .single();
  if (error) throw error;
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
  process.env.SUPABASE_SERVICE_ROLE_KEY = read("SERVICE_ROLE_KEY");
  admin = createClient<Database>(read("API_URL"), read("SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });

  const category = await admin.from("categories").select("id").limit(1).single();
  if (category.error) throw category.error;
  const product = await admin
    .from("products")
    .insert({
      category_id: category.data.id,
      name: `Sáo thử thư ${suffix}`,
      slug: `t33-${suffix}`,
      price: 500_000,
      status: "published",
    })
    .select("id")
    .single();
  if (product.error) throw product.error;
  productId = product.data.id;
  const variant = await admin
    .from("variants")
    .insert({ product_id: productId, name: "Đô", sku: `T33-${suffix}`, price: 500_000, stock: 50 })
    .select("id")
    .single();
  if (variant.error) throw variant.error;
  variantId = variant.data.id;
});

beforeEach(() => {
  sent = [];
  replies = [];
  vi.stubEnv("RESEND_API_KEY", "khoa-thu");
  vi.stubEnv("EMAIL_FROM", "Bittersweet <don-hang@vidu.test>");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) !== "https://api.resend.com/emails") return realFetch(input, init);
    sent.push({
      key: new Headers(init?.headers).get("Idempotency-Key") ?? "",
      body: JSON.parse(String(init?.body)),
    });
    return Response.json({ message: EMAIL }, { status: replies.shift() ?? 200 });
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await admin.from("stock_moves").delete().eq("variant_id", variantId);
  await admin.from("order_items").delete().in("order_id", orderIds);
  await admin.from("orders").delete().in("id", orderIds);
  await admin.from("products").delete().eq("id", productId);
});

it("ba lần gọi cùng lúc chỉ gửi một thư, không lộ người nhận", async () => {
  const id = await order();
  await Promise.all([1, 2, 3].map(() => sendOrderConfirmation(id)));
  await sendOrderConfirmation(id);

  expect(sent).toHaveLength(1);
  const [{ key, body }] = sent;
  expect(key).toContain(id);
  expect(body.to).toBe(EMAIL);
  expect(body.from).toContain("don-hang@vidu.test");
  expect(body.text).toContain("525.000");
  for (const secret of [PHONE, ADDRESS, "Tên Người Nhận"]) {
    expect(JSON.stringify(body)).not.toContain(secret);
  }
  expect((await sentAt(id)).confirmation_sent_at).not.toBeNull();
});

it("Resend hỏng thì đơn vẫn nguyên, thử lại một lần, lần gọi sau gửi được", async () => {
  const id = await order();
  replies = [500, 503];
  await sendOrderConfirmation(id);
  expect(sent).toHaveLength(2);
  expect(sent[0].key).toBe(sent[1].key);
  expect(await sentAt(id)).toEqual({ confirmation_sent_at: null, status: "da_xac_nhan" });
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(EMAIL);

  await sendOrderConfirmation(id);
  expect(sent).toHaveLength(3);
  expect((await sentAt(id)).confirmation_sent_at).not.toBeNull();
});

it("Resend từ chối hẳn thì không gọi lại", async () => {
  const id = await order();
  replies = [403];
  await sendOrderConfirmation(id);
  expect(sent).toHaveLength(1);
  expect((await sentAt(id)).confirmation_sent_at).toBeNull();
});

it("đơn chuyển khoản chỉ gửi sau khi nhận đủ tiền", async () => {
  const id = await order(EMAIL, "chuyen_khoan");
  await sendOrderConfirmation(id);
  expect(sent).toHaveLength(0);

  // Đổi trạng thái thẳng cho gọn, việc webhook nhận tiền đã có test riêng.
  await admin.from("orders").update({ status: "da_xac_nhan" }).eq("id", id);
  await sendOrderConfirmation(id);
  expect(sent).toHaveLength(1);
  expect(sent[0].body.text).toContain("đã nhận được tiền chuyển khoản");
});

it("không có email, hoặc chưa cấu hình Resend, thì không gửi gì", async () => {
  await sendOrderConfirmation(await order(null));
  expect(sent).toHaveLength(0);

  const id = await order();
  vi.stubEnv("RESEND_API_KEY", "");
  await sendOrderConfirmation(id);
  expect(sent).toHaveLength(0);
  expect((await sentAt(id)).confirmation_sent_at).toBeNull();
});
