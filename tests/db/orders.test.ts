import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { createPublicClient } from "@/lib/db";
import {
  createOrder,
  findOrderId,
  loadOrderSummary,
  placeOrder,
  type CreateOrderInput,
  type OrderResult,
  type PlaceOrderInput,
} from "@/lib/orders";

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
const productIds: string[] = [];
const variantIds: string[] = [];
const orderIds = new Set<string>();

let variantCod = "";
let variantTransfer = "";
let variantIdempotent = "";
let variantLast = "";
let variantDraft = "";
let variantPrivate = "";
let variantWeb = "";
let variantSample = "";

async function createFixture(options: {
  label: string;
  productStatus: "draft" | "published";
  price: number;
  stock: number;
}) {
  const { label, productStatus, price, stock } = options;
  const { data: product, error: productError } = await admin
    .from("products")
    .insert({
      category_id: categoryId,
      name: `Sản phẩm ${label}`,
      slug: `san-pham-${label}-${suffix}`,
      price,
      status: productStatus,
    })
    .select("id")
    .single();
  expect(productError).toBeNull();
  productIds.push(product!.id);

  const { data: variant, error: variantError } = await admin
    .from("variants")
    .insert({
      product_id: product!.id,
      name: `Biến thể ${label}`,
      sku: `SKU-${label}-${suffix}`,
      price,
      stock,
    })
    .select("id")
    .single();
  expect(variantError).toBeNull();
  variantIds.push(variant!.id);
  return variant!.id;
}

async function trackedOrder(input: CreateOrderInput): Promise<OrderResult> {
  const result = await createOrder(input);
  orderIds.add(result.id);
  return result;
}

async function readVariant(id: string) {
  const { data, error } = await admin
    .from("variants")
    .select("stock, reserved")
    .eq("id", id)
    .single();
  expect(error).toBeNull();
  return data!;
}

beforeAll(async () => {
  const env = localEnv();
  process.env.NEXT_PUBLIC_SUPABASE_URL = env.apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.anonKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = env.serviceRoleKey;

  admin = createClient<Database>(env.apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false },
  });
  anon = createPublicClient();
  suffix = randomUUID().slice(0, 8);

  const { data: category, error: categoryError } = await admin
    .from("categories")
    .insert({ name: "Danh mục đơn hàng", slug: `don-hang-${suffix}` })
    .select("id")
    .single();
  expect(categoryError).toBeNull();
  categoryId = category!.id;

  variantCod = await createFixture({
    label: "cod",
    productStatus: "published",
    price: 3_500_000,
    stock: 10,
  });
  variantTransfer = await createFixture({
    label: "chuyen-khoan",
    productStatus: "published",
    price: 12_000_000,
    stock: 10,
  });
  variantIdempotent = await createFixture({
    label: "trung",
    productStatus: "published",
    price: 2_000_000,
    stock: 10,
  });
  variantLast = await createFixture({
    label: "mon-cuoi",
    productStatus: "published",
    price: 2_000_000,
    stock: 1,
  });
  variantDraft = await createFixture({
    label: "ban-nhap",
    productStatus: "draft",
    price: 1_500_000,
    stock: 5,
  });
  variantPrivate = await createFixture({
    label: "khach-khac",
    productStatus: "published",
    price: 1_000_000,
    stock: 3,
  });
  variantWeb = await createFixture({
    label: "dat-web",
    productStatus: "published",
    price: 500_000,
    stock: 5,
  });
  variantSample = await createFixture({
    label: "hang-mau",
    productStatus: "published",
    price: 500_000,
    stock: 5,
  });
  const { error: sampleError } = await admin
    .from("products")
    .update({ is_sample: true })
    .eq("slug", `san-pham-hang-mau-${suffix}`);
  expect(sampleError).toBeNull();
});

afterAll(async () => {
  if (!admin) return;

  const ids = [...orderIds];
  if (ids.length > 0) {
    await admin.from("stock_moves").delete().in("order_id", ids);
    await admin.from("order_items").delete().in("order_id", ids);
    await admin.from("orders").delete().in("id", ids);
  }

  const variantIdsToDelete = variantIds.filter(Boolean);
  if (variantIdsToDelete.length > 0) {
    await admin.from("stock_moves").delete().in("variant_id", variantIdsToDelete);
    await admin.from("order_items").delete().in("variant_id", variantIdsToDelete);
    await admin.from("variants").delete().in("id", variantIdsToDelete);
  }

  const productIdsToDelete = productIds.filter(Boolean);
  if (productIdsToDelete.length > 0) {
    await admin.from("products").delete().in("id", productIdsToDelete);
  }

  if (categoryId) {
    await admin.from("categories").delete().eq("id", categoryId);
  }
});

describe("create_order", () => {
  it("đơn COD không tự hết hạn, tính tiền từ database và chép tên, giá vào đơn", async () => {
    const key = `cod-${randomUUID()}`;
    const result = await trackedOrder({
      idempotencyKey: key,
      paymentMethod: "cod",
      items: [{ variantId: variantCod, quantity: 2 }],
    });

    expect(result).toMatchObject({
      status: "da_xac_nhan",
      payment_method: "cod",
      total: 7_000_000,
      expires_at: null,
      idempotent: false,
    });
    expect(result.code).toMatch(/^BS-\d{6}-[0-9A-F]{8}$/);

    const { data: orderRow, error: orderError } = await admin
      .from("orders")
      .select("*")
      .eq("id", result.id)
      .single();
    expect(orderError).toBeNull();
    expect(orderRow).toMatchObject({
      id: result.id,
      code: result.code,
      idempotency_key: key,
      payment_method: "cod",
      status: "da_xac_nhan",
      total: 7_000_000,
      expires_at: null,
    });

    const { data: items, error: itemsError } = await admin
      .from("order_items")
      .select("*")
      .eq("order_id", result.id);
    expect(itemsError).toBeNull();
    expect(items).toHaveLength(1);
    expect(items![0]).toMatchObject({
      order_id: result.id,
      variant_id: variantCod,
      product_name: "Sản phẩm cod",
      variant_name: "Biến thể cod",
      sku: `SKU-cod-${suffix}`,
      unit_price: 3_500_000,
      quantity: 2,
      line_total: 7_000_000,
    });

    expect(await readVariant(variantCod)).toMatchObject({
      stock: 8,
      reserved: 2,
    });

    const { data: moves, error: movesError } = await admin
      .from("stock_moves")
      .select("variant_id, order_id, quantity, reason")
      .eq("order_id", result.id);
    expect(movesError).toBeNull();
    expect(moves).toEqual([
      {
        variant_id: variantCod,
        order_id: result.id,
        quantity: -2,
        reason: "dat_hang",
      },
    ]);

    const duplicate = await trackedOrder({
      idempotencyKey: key,
      paymentMethod: "cod",
      items: [{ variantId: variantCod, quantity: 5 }],
    });
    expect(duplicate).toEqual({ ...result, idempotent: true });

    const { data: ordersWithKey, error: keyError } = await admin
      .from("orders")
      .select("id")
      .eq("idempotency_key", key);
    expect(keyError).toBeNull();
    expect(ordersWithKey).toEqual([{ id: result.id }]);

    const { data: itemsAfter } = await admin
      .from("order_items")
      .select("id")
      .eq("order_id", result.id);
    expect(itemsAfter).toHaveLength(1);

    const { data: movesAfter } = await admin
      .from("stock_moves")
      .select("id")
      .eq("order_id", result.id);
    expect(movesAfter).toHaveLength(1);

    expect(await readVariant(variantCod)).toMatchObject({
      stock: 8,
      reserved: 2,
    });
  });

  it("đơn chuyển khoản giữ hàng đúng 15 phút", async () => {
    const result = await trackedOrder({
      idempotencyKey: `ck-${randomUUID()}`,
      paymentMethod: "chuyen_khoan",
      items: [{ variantId: variantTransfer, quantity: 1 }],
    });

    expect(result).toMatchObject({
      status: "cho_thanh_toan",
      payment_method: "chuyen_khoan",
      total: 12_000_000,
      idempotent: false,
    });
    expect(result.expires_at).not.toBeNull();
    expect(Date.parse(result.expires_at!) - Date.parse(result.created_at)).toBe(
      15 * 60 * 1000,
    );
    expect(await readVariant(variantTransfer)).toMatchObject({
      stock: 9,
      reserved: 1,
    });
  });

  it("gửi trùng cùng lúc một mã chỉ tạo một đơn", async () => {
    const key = `trung-${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        trackedOrder({
          idempotencyKey: key,
          paymentMethod: "cod",
          items: [{ variantId: variantIdempotent, quantity: 2 }],
        }),
      ),
    );

    const orderId = results[0].id;
    for (const result of results) {
      expect(result.id).toBe(orderId);
      expect(result.total).toBe(4_000_000);
    }
    expect(results.filter((result) => !result.idempotent)).toHaveLength(1);
    expect(results.filter((result) => result.idempotent)).toHaveLength(4);

    const { data: orders, error: ordersError } = await admin
      .from("orders")
      .select("id")
      .eq("idempotency_key", key);
    expect(ordersError).toBeNull();
    expect(orders).toEqual([{ id: orderId }]);

    const { data: items } = await admin
      .from("order_items")
      .select("id")
      .eq("order_id", orderId);
    expect(items).toHaveLength(1);

    const { data: moves } = await admin
      .from("stock_moves")
      .select("id")
      .eq("order_id", orderId);
    expect(moves).toHaveLength(1);

    expect(await readVariant(variantIdempotent)).toMatchObject({
      stock: 8,
      reserved: 2,
    });
  });

  it("20 yêu cầu cùng lúc mua món cuối chỉ có 1 đơn thành công", async () => {
    const prefix = `cuoi-${randomUUID().slice(0, 8)}-`;
    const attempts = Array.from({ length: 20 }, (_, index) =>
      trackedOrder({
        idempotencyKey: `${prefix}${index}`,
        paymentMethod: index % 2 === 0 ? "chuyen_khoan" : "cod",
        items: [{ variantId: variantLast, quantity: 1 }],
      }),
    );
    const settled = await Promise.allSettled(attempts);

    const fulfilled = settled.filter(
      (result): result is PromiseFulfilledResult<OrderResult> =>
        result.status === "fulfilled",
    );
    const rejected = settled.filter(
      (result): result is PromiseRejectedResult =>
        result.status === "rejected",
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(19);
    for (const failure of rejected) {
      expect(failure.reason).toBeInstanceOf(Error);
      expect((failure.reason as Error).message).toContain("Không đủ tồn kho");
    }

    const orderId = fulfilled[0].value.id;
    expect(fulfilled[0].value.total).toBe(2_000_000);

    const { data: orders, error: ordersError } = await admin
      .from("orders")
      .select("id")
      .like("idempotency_key", `${prefix}%`);
    expect(ordersError).toBeNull();
    expect(orders).toEqual([{ id: orderId }]);

    const { data: items, error: itemsError } = await admin
      .from("order_items")
      .select("order_id, variant_id, quantity")
      .eq("variant_id", variantLast);
    expect(itemsError).toBeNull();
    expect(items).toEqual([
      { order_id: orderId, variant_id: variantLast, quantity: 1 },
    ]);

    const { data: moves, error: movesError } = await admin
      .from("stock_moves")
      .select("order_id, variant_id, quantity, reason")
      .eq("variant_id", variantLast);
    expect(movesError).toBeNull();
    expect(moves).toEqual([
      {
        order_id: orderId,
        variant_id: variantLast,
        quantity: -1,
        reason: "dat_hang",
      },
    ]);

    expect(await readVariant(variantLast)).toMatchObject({
      stock: 0,
      reserved: 1,
    });
  });

  it("không bán được biến thể của sản phẩm nháp", async () => {
    const key = `nhap-${randomUUID()}`;

    await expect(
      trackedOrder({
        idempotencyKey: key,
        paymentMethod: "cod",
        items: [{ variantId: variantDraft, quantity: 1 }],
      }),
    ).rejects.toThrow("Sản phẩm không còn bán");

    const { data: orders, error: ordersError } = await admin
      .from("orders")
      .select("id")
      .eq("idempotency_key", key);
    expect(ordersError).toBeNull();
    expect(orders).toEqual([]);
    expect(await readVariant(variantDraft)).toMatchObject({
      stock: 5,
      reserved: 0,
    });

    const { data: moves, error: movesError } = await admin
      .from("stock_moves")
      .select("id")
      .eq("variant_id", variantDraft);
    expect(movesError).toBeNull();
    expect(moves).toEqual([]);
  });

  it("khách không gọi thẳng được create_order và không đọc được đơn của người khác", async () => {
    const key = `khach-${randomUUID()}`;
    const directCall = await anon.rpc("create_order", {
      p_idempotency_key: key,
      p_payment_method: "cod",
      p_items: [{ variantId: variantPrivate, quantity: 1 }],
    });
    expect(directCall.error).not.toBeNull();
    expect(directCall.data).toBeNull();

    const { data: invented, error: inventedError } = await admin
      .from("orders")
      .select("id")
      .eq("idempotency_key", key);
    expect(inventedError).toBeNull();
    expect(invented).toEqual([]);

    const created = await trackedOrder({
      idempotencyKey: `that-${randomUUID()}`,
      paymentMethod: "cod",
      items: [{ variantId: variantPrivate, quantity: 1 }],
    });

    const ordersRead = await anon
      .from("orders")
      .select("id, code, total")
      .eq("id", created.id);
    expect(ordersRead.error).not.toBeNull();
    expect(ordersRead.data).toBeNull();

    const itemsRead = await anon
      .from("order_items")
      .select("id")
      .eq("order_id", created.id);
    expect(itemsRead.error).not.toBeNull();
    expect(itemsRead.data).toBeNull();

    const movesRead = await anon
      .from("stock_moves")
      .select("id")
      .eq("order_id", created.id);
    expect(movesRead.error).not.toBeNull();
    expect(movesRead.data).toBeNull();

    const insertAttempt = await anon.from("orders").insert({
      code: `BS-FAKE-${suffix}`,
      idempotency_key: `fake-${randomUUID()}`,
      payment_method: "cod",
      status: "da_xac_nhan",
      total: 1,
    });
    expect(insertAttempt.error).not.toBeNull();

    const updateAttempt = await anon
      .from("orders")
      .update({ status: "da_huy" })
      .eq("id", created.id);
    expect(updateAttempt.error).not.toBeNull();

    const deleteAttempt = await anon
      .from("orders")
      .delete()
      .eq("id", created.id);
    expect(deleteAttempt.error).not.toBeNull();

    const { data: stillThere, error: stillError } = await admin
      .from("orders")
      .select("status, total")
      .eq("id", created.id)
      .single();
    expect(stillError).toBeNull();
    expect(stillThere).toEqual({ status: "da_xac_nhan", total: 1_000_000 });
  });
});

describe("place_order", () => {
  const order = (patch: Partial<PlaceOrderInput> = {}): PlaceOrderInput => ({
    idempotencyKey: randomUUID(),
    paymentMethod: "cod",
    items: [{ variantId: variantWeb, quantity: 1 }],
    recipient: {
      name: "Khách thử",
      phone: "0901234567",
      email: null,
      delivery: "hcm",
      address: "1 Đường Thử, Phường Thử",
      note: null,
    },
    shippingFee: 40_000,
    expectedTotal: 540_000,
    allowSample: false,
    ...patch,
  });

  async function place(input: PlaceOrderInput) {
    const result = await placeOrder(input);
    if (result.ok) orderIds.add(result.id);
    return result;
  }

  async function countOrders(key: string) {
    const { data } = await admin
      .from("orders")
      .select("id")
      .eq("idempotency_key", key);
    return data!.length;
  }

  it("lưu người nhận, cộng phí giao vào tổng, bấm đặt nhiều lần chỉ ra một đơn", async () => {
    const input = order();
    const results = await Promise.all([place(input), place(input), place(input)]);
    expect(new Set(results.map((result) => result.ok && result.id)).size).toBe(1);
    expect(await countOrders(input.idempotencyKey)).toBe(1);
    expect(await readVariant(variantWeb)).toEqual({ stock: 4, reserved: 1 });

    const [first] = results;
    if (!first.ok) throw new Error("Không tạo được đơn");
    const { data } = await admin
      .from("orders")
      .select("recipient_name, recipient_phone, delivery, address, shipping_fee, total")
      .eq("id", first.id)
      .single();
    expect(data).toEqual({
      recipient_name: "Khách thử",
      recipient_phone: "0901234567",
      delivery: "hcm",
      address: "1 Đường Thử, Phường Thử",
      shipping_fee: 40_000,
      total: 540_000,
    });

    const summary = await loadOrderSummary(first.id);
    expect(summary).toMatchObject({ total: 540_000, shipping_fee: 40_000 });
    expect(JSON.stringify(summary)).not.toMatch(/0901234567|Khách thử|Đường Thử/);
  });

  it("tổng khác số khách thấy thì không tạo đơn và không trừ tồn", async () => {
    const before = await readVariant(variantWeb);
    const input = order({ expectedTotal: 539_999 });
    expect(await place(input)).toEqual({ ok: false, reason: "total" });
    expect(await countOrders(input.idempotencyKey)).toBe(0);
    expect(await readVariant(variantWeb)).toEqual(before);
  });

  it("thiếu tồn và thiếu người nhận đều bị từ chối", async () => {
    expect(
      await place(
        order({
          items: [{ variantId: variantWeb, quantity: 99 }],
          expectedTotal: 49_540_000,
        }),
      ),
    ).toEqual({ ok: false, reason: "stock" });
    const input = order();
    expect(
      await place({ ...input, recipient: { ...input.recipient, name: " " } }),
    ).toEqual({ ok: false, reason: "unknown" });
    expect(await countOrders(input.idempotencyKey)).toBe(0);
  });

  it("hàng mẫu chỉ người của tiệm đặt thử được", async () => {
    const items = [{ variantId: variantSample, quantity: 1 }];
    expect(await place(order({ items }))).toEqual({ ok: false, reason: "sample" });
    expect(await readVariant(variantSample)).toEqual({ stock: 5, reserved: 0 });
    expect((await place(order({ items, allowSample: true }))).ok).toBe(true);
  });

  it("khách không gọi thẳng được place_order", async () => {
    const { error } = await anon.rpc("place_order", {
      p_idempotency_key: randomUUID(),
      p_payment_method: "cod",
      p_items: [{ variantId: variantWeb, quantity: 1 }],
      p_recipient: { name: "A", phone: "0901234567", delivery: "tai_tiem" },
      p_shipping_fee: 0,
      p_expected_total: 500_000,
      p_allow_sample: true,
    });
    expect(error?.code).toBe("42501");
  });

  it("tra cứu cần đúng cả mã đơn và số điện thoại", async () => {
    const result = await place(order());
    if (!result.ok) throw new Error("Không tạo được đơn");
    const { code } = (await loadOrderSummary(result.id))!;
    expect(await findOrderId(code, "0901234567")).toBe(result.id);
    expect(await findOrderId(code, "0901234568")).toBeNull();
    expect(await findOrderId("BS-261225-00000000", "0901234567")).toBeNull();
  });

  it("mã đơn sai trả null", async () => {
    expect(await loadOrderSummary("abc")).toBeNull();
    expect(await loadOrderSummary(randomUUID())).toBeNull();
  });

  it("chọn chuyển khoản: đơn chờ thanh toán, giữ hàng 15 phút", async () => {
    const result = await place(order({ paymentMethod: "chuyen_khoan" }));
    expect(result).toMatchObject({ ok: true, paymentMethod: "chuyen_khoan" });
    if (!result.ok) return;
    const { data } = await admin
      .from("orders")
      .select("status, expires_at, created_at")
      .eq("id", result.id)
      .single();
    expect(data!.status).toBe("cho_thanh_toan");
    expect(
      Date.parse(data!.expires_at!) - Date.parse(data!.created_at),
    ).toBe(15 * 60 * 1000);
  });
});
