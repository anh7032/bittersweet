import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getCurrentAccount } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { loadMyOrders, loadMyRecipient, placeOrder } from "@/lib/orders";

type Client = SupabaseClient<Database>;

const suffix = randomUUID().slice(0, 8);
const orderIds: string[] = [];
let admin: Client;
let anon: Client;
let lan: { id: string; client: Client };
let minh: { id: string; client: Client };
let categoryId = "";
let productId = "";
let variantId = "";

beforeAll(async () => {
  const env: Record<string, string | undefined> = { ...process.env };
  if (!env.API_URL || !env.ANON_KEY || !env.SERVICE_ROLE_KEY) {
    const status = execSync("npx supabase status -o env", { encoding: "utf8" });
    for (const [, key, value] of status.matchAll(/^([A-Z0-9_]+)="?(.*?)"?\r?$/gm)) env[key] = value;
  }
  // CI để nguyên dấu ngoặc kép quanh giá trị.
  const read = (key: string) => (env[key] ?? "").replace(/^"|"$/g, "");
  const url = read("API_URL");
  const serviceKey = read("SERVICE_ROLE_KEY");
  const anonKey = read("ANON_KEY");
  process.env.NEXT_PUBLIC_SUPABASE_URL = url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
  const auth = { persistSession: false, autoRefreshToken: false };
  admin = createClient<Database>(url, serviceKey, { auth });
  anon = createClient<Database>(url, anonKey, { auth });

  const signIn = async (label: string) => {
    const email = `don-${label}-${suffix}@vidu.test`;
    const password = randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const client = createClient<Database>(url, anonKey, { auth });
    expect((await client.auth.signInWithPassword({ email, password })).error).toBeNull();
    return { id: created.data.user!.id, client };
  };
  lan = await signIn("lan");
  minh = await signIn("minh");

  const category = await admin.from("categories").insert({ name: "Đơn của tôi", slug: `dct-${suffix}` }).select("id").single();
  categoryId = category.data!.id;
  const product = await admin.from("products").insert({ category_id: categoryId, name: "Sáo", slug: `dct-${suffix}`, price: 1, status: "published" }).select("id").single();
  productId = product.data!.id;
  const variant = await admin.from("variants").insert({ product_id: productId, name: "Đô", sku: `DCT-${suffix}`, price: 200_000, stock: 9 }).select("id").single();
  variantId = variant.data!.id;
});

afterAll(async () => {
  await admin.from("stock_moves").delete().eq("variant_id", variantId);
  await admin.from("order_items").delete().in("order_id", orderIds);
  await admin.from("orders").delete().in("id", orderIds);
  await admin.from("products").delete().eq("id", productId);
  await admin.from("categories").delete().eq("id", categoryId);
  for (const user of [lan, minh]) if (user) await admin.auth.admin.deleteUser(user.id);
});

async function order(userId?: string) {
  const result = await placeOrder({
    idempotencyKey: randomUUID(),
    paymentMethod: "cod",
    items: [{ variantId, quantity: 1 }],
    recipient: { name: "Lan", phone: "0901234567", email: null, delivery: "hcm", address: "1 Đường Thử, Phường Thử", note: null },
    shippingFee: 25_000,
    expectedTotal: 225_000,
    allowSample: false,
    userId,
  });
  if (!result.ok) throw new Error(result.reason);
  orderIds.push(result.id);
  return result.id;
}

describe("đơn của tôi", () => {
  it("chỉ chủ đơn đọc được, người khác biết mã vẫn không đọc được", async () => {
    const mine = await order(lan.id);
    const guest = await order();

    expect((await loadMyOrders(lan.client)).map((row) => row.id)).toEqual([mine]);
    expect(await loadMyRecipient(lan.client, mine)).toMatchObject({ recipient_phone: "0901234567" });

    expect(await loadMyOrders(minh.client)).toEqual([]);
    expect(await loadMyRecipient(minh.client, mine)).toBeNull();
    expect(await loadMyRecipient(anon, mine)).toBeNull();
    expect(await loadMyRecipient(lan.client, guest)).toBeNull();
    const items = await minh.client.from("order_items").select("id").eq("order_id", mine);
    expect(items.data).toEqual([]);
  });

  it("khách không sửa được đơn, kể cả đơn của mình", async () => {
    const mine = await order(lan.id);
    expect((await lan.client.from("orders").update({ total: 1 }).eq("id", mine)).error).not.toBeNull();
    expect((await lan.client.from("orders").delete().eq("id", mine)).error).not.toBeNull();
  });

  it("xóa tài khoản thì đơn vẫn còn", async () => {
    const id = await order(minh.id);
    await admin.auth.admin.deleteUser(minh.id);
    const { data } = await admin.from("orders").select("user_id, total").eq("id", id).single();
    expect(data).toEqual({ user_id: null, total: 225_000 });
  });
});

describe("hồ sơ", () => {
  it("sửa được của mình, không sửa được của người khác hay vai trò", async () => {
    const other = await admin.auth.admin.createUser({ email: `don-khac-${suffix}@vidu.test`, email_confirm: true });
    const otherId = other.data.user!.id;
    try {
      const own = await lan.client.from("profiles").update({ full_name: "Lan", phone: "0901234567" }).eq("id", lan.id).select("id");
      expect(own.data).toHaveLength(1);
      expect(await getCurrentAccount(lan.client)).toMatchObject({ role: "khach", name: "Lan", phone: "0901234567", address: "" });

      const theirs = await lan.client.from("profiles").update({ full_name: "Phá" }).eq("id", otherId).select("id");
      expect(theirs.data).toEqual([]);
      expect((await lan.client.from("profiles").update({ role: "chu_tiem" }).eq("id", lan.id)).error).not.toBeNull();
      expect((await lan.client.from("profiles").update({ phone: "<script>" }).eq("id", lan.id)).error).not.toBeNull();
    } finally {
      await admin.auth.admin.deleteUser(otherId);
    }
  });
});
