import { execFileSync, execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAdminReturnDetail, listAdminReturns } from "@/lib/admin-returns";
import type { Database } from "@/lib/database.types";
import { loadCustomerReturnPage, uploadReturnPhotos } from "@/lib/return-service";
import { RETURN_PHOTO_BUCKET } from "@/lib/returns";

type Client = SupabaseClient<Database>;
type OrderStatus = Database["public"]["Enums"]["order_status"];
type User = { id: string; client: Client };
type Order = { id: string; phone: string; items: string[] };

const DAY = 24 * 60 * 60 * 1000;
const UNKNOWN = "Không tìm thấy đơn hàng khớp thông tin xác minh";

let env: { apiUrl: string; anonKey: string; serviceKey: string };
let service: Client;
let anon: Client;
let staff: User;
let owner: User;
let stranger: User;
let categoryId = "";
const productIds: string[] = [];
const variantIds: string[] = [];
const orderIds: string[] = [];

function newClient(key: string): Client {
  return createClient<Database>(env.apiUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Lùi giờ và dọn sổ lịch sử: service_role cố ý không có quyền làm hai việc này. */
function runSql(sql: string): void {
  const [container] = execFileSync(
    "docker",
    ["ps", "--filter", "name=supabase_db_", "--format", "{{.Names}}"],
    { encoding: "utf8" },
  )
    .trim()
    .split(/\r?\n/);
  execFileSync(
    "docker",
    ["exec", "-i", container, "psql", "-U", "postgres", "-X", "-q", "-v", "ON_ERROR_STOP=1"],
    { input: sql, encoding: "utf8" },
  );
}

async function createUser(role: "khach" | "nhan_vien"): Promise<User> {
  const email = `t61-${role}-${randomUUID().slice(0, 8)}@vidu.test`;
  const password = "matkhau123";
  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  const profile = await service.from("profiles").update({ role }).eq("id", data.user.id);
  if (profile.error) throw profile.error;
  const client = newClient(env.anonKey);
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, client };
}

async function createVariant(stock = 10, price = 1_000_000): Promise<string> {
  const code = randomUUID().slice(0, 8);
  const product = await service
    .from("products")
    .insert({
      category_id: categoryId,
      name: `Sáo T61 ${code}`,
      slug: `t61-${code}`,
      price,
      status: "published",
    })
    .select("id")
    .single();
  if (product.error) throw product.error;
  productIds.push(product.data.id);
  const variant = await service
    .from("variants")
    .insert({ product_id: product.data.id, name: "Đô", sku: `T61-${code}`, price, stock })
    .select("id")
    .single();
  if (variant.error) throw variant.error;
  variantIds.push(variant.data.id);
  const move = await service
    .from("stock_moves")
    .insert({ variant_id: variant.data.id, quantity: stock, reason: "kiem_kho" });
  if (move.error) throw move.error;
  return variant.data.id;
}

/** Đơn COD đi hết các bước như thật; daysAgo lùi mốc hoàn tất. */
async function createOrder(
  items: { variantId: string; quantity: number }[],
  options: { until?: OrderStatus; msAgo?: number; userId?: string; shippingFee?: number } = {},
): Promise<Order> {
  const { data, error } = await service.rpc("create_order", {
    p_idempotency_key: `t61-${randomUUID()}`,
    p_payment_method: "cod",
    p_items: items,
  });
  if (error) throw error;
  const { id } = data as unknown as { id: string };
  orderIds.push(id);
  const phone = `09${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
  const update = await service
    .from("orders")
    .update({
      recipient_name: "Khách T61",
      recipient_phone: phone,
      delivery: "hcm",
      address: "1 Đường Thử",
      user_id: options.userId ?? null,
      shipping_fee: options.shippingFee ?? 0,
    })
    .eq("id", id);
  if (update.error) throw update.error;

  const steps: OrderStatus[] = ["da_xac_nhan", "dang_dong_goi", "dang_giao", "hoan_tat"];
  const until = steps.indexOf(options.until ?? "hoan_tat");
  for (let step = 0; step < until; step += 1) {
    const change = await service.rpc("change_order_status", {
      p_order_id: id,
      p_from: steps[step],
      p_to: steps[step + 1],
      p_note: "",
      p_staff: staff.id,
    });
    if (change.error) throw change.error;
  }
  if (options.msAgo !== undefined) {
    runSql(
      `update public.order_events set created_at = now() - interval '${options.msAgo} milliseconds' where order_id = '${id}' and to_status = 'hoan_tat';`,
    );
  }
  const rows = await service
    .from("order_items")
    .select("id, variant_id")
    .eq("order_id", id);
  if (rows.error) throw rows.error;
  return {
    id,
    phone,
    items: items.map(
      (item) => rows.data.find((row) => row.variant_id === item.variantId)!.id,
    ),
  };
}

function request(
  order: Order,
  quantities: number[],
  as: { phone?: string; userId?: string | null } = {},
  client: Client = service,
) {
  return client.rpc("create_return_request", {
    p_order_id: order.id,
    p_phone: as.phone ?? order.phone,
    p_user_id: as.userId ?? null,
    p_reason: "loi_ky_thuat",
    p_description: "Kèn bị rè",
    p_photo_paths: [],
    p_items: quantities
      .map((quantity, index) => ({ orderItemId: order.items[index], quantity }))
      .filter((item) => item.quantity !== 0),
  });
}

async function requestOk(order: Order, quantities: number[]): Promise<string> {
  const { data, error } = await request(order, quantities);
  expect(error).toBeNull();
  return (data as unknown as { id: string }).id;
}

const review = (id: string, decision: "da_duyet" | "tu_choi", note: string | null = null, staffId = staff.id) =>
  service.rpc("review_return", {
    p_return_id: id,
    p_decision: decision,
    p_note: note,
    p_staff: staffId,
  });

async function receive(id: string, damaged = 0, staffId = staff.id) {
  const { data, error } = await service
    .from("return_items")
    .select("id, quantity")
    .eq("return_request_id", id);
  if (error) throw error;
  return service.rpc("receive_return", {
    p_return_id: id,
    p_items: data.map((item) => ({
      returnItemId: item.id,
      restockQuantity: item.quantity - damaged,
      damagedQuantity: damaged,
    })),
    p_note: null,
    p_staff: staffId,
  });
}

const refund = (id: string, amount: number, staffId = staff.id) =>
  service.rpc("mark_refunded", {
    p_return_id: id,
    p_amount: amount,
    p_method: "tien_mat",
    p_staff: staffId,
  });

/** Trả một lần trọn vẹn tới bước đã nhận hàng. */
async function returned(order: Order, quantities: number[], damaged = 0) {
  const id = await requestOk(order, quantities);
  expect((await review(id, "da_duyet")).error).toBeNull();
  expect((await receive(id, damaged)).error).toBeNull();
  return id;
}

/** Tồn đúng số mong đợi và luôn bằng tổng sổ kho. */
async function expectStock(variantId: string, stock: number) {
  const variant = await service
    .from("variants")
    .select("stock, reserved")
    .eq("id", variantId)
    .single();
  expect(variant.data).toEqual({ stock, reserved: 0 });
  const moves = await service
    .from("stock_moves")
    .select("quantity")
    .eq("variant_id", variantId);
  expect(moves.data!.reduce((sum, move) => sum + move.quantity, 0)).toBe(stock);
}

async function orderStatus(id: string) {
  const { data } = await service.from("orders").select("status").eq("id", id).single();
  return data!.status;
}

beforeAll(async () => {
  const values: Record<string, string | undefined> = { ...process.env };
  if (!values.API_URL || !values.ANON_KEY || !values.SERVICE_ROLE_KEY) {
    const output = execSync("npx supabase status -o env", { encoding: "utf8" });
    for (const line of output.split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
      if (match) values[match[1]] = match[2];
    }
  }
  const read = (key: string) => (values[key] ?? "").replace(/^"|"$/g, "");
  env = {
    apiUrl: read("API_URL"),
    anonKey: read("ANON_KEY"),
    serviceKey: read("SERVICE_ROLE_KEY"),
  };
  service = newClient(env.serviceKey);
  anon = newClient(env.anonKey);
  staff = await createUser("nhan_vien");
  owner = await createUser("khach");
  stranger = await createUser("khach");

  // Danh mục ken-sao có sẵn từ migration.
  const category = await service
    .from("categories")
    .select("id")
    .eq("slug", "ken-sao")
    .single();
  if (category.error) throw category.error;
  categoryId = category.data.id;
});

afterAll(async () => {
  const list = (ids: string[]) => ids.map((id) => `'${id}'`).join(",") || "null";
  runSql(`
    delete from public.return_requests where order_id in (${list(orderIds)});
    delete from public.stock_moves where variant_id in (${list(variantIds)});
    delete from public.order_events where order_id in (${list(orderIds)});
    delete from public.order_items where order_id in (${list(orderIds)});
    delete from public.orders where id in (${list(orderIds)});
    delete from public.products where id in (${list(productIds)});
  `);
  for (const user of [staff, owner, stranger]) {
    if (user) await service.auth.admin.deleteUser(user.id);
  }
});

describe("gửi yêu cầu đổi trả", () => {
  it("chỉ nhận trong 7 ngày, đúng mốc 7 ngày thì từ chối", async () => {
    const variant = await createVariant();
    const item = [{ variantId: variant, quantity: 1 }];

    const onTime = await createOrder(item, { msAgo: 7 * DAY - 60_000 });
    expect((await request(onTime, [1])).error).toBeNull();

    const late = await createOrder(item, { msAgo: 7 * DAY });
    expect((await request(late, [1])).error?.message).toContain("quá thời hạn 7 ngày");
  });

  it("chỉ nhận đơn đã hoàn tất", async () => {
    const variant = await createVariant();
    const order = await createOrder([{ variantId: variant, quantity: 1 }], {
      until: "dang_giao",
    });
    expect((await request(order, [1])).error?.message).toContain("đã hoàn tất");
  });

  it("sai số điện thoại, sai chủ hay sai mã đơn đều nhận cùng một câu", async () => {
    const variant = await createVariant();
    const order = await createOrder([{ variantId: variant, quantity: 1 }], {
      userId: owner.id,
    });
    const wrong = await Promise.all([
      request(order, [1], { phone: "0900000000" }),
      request(order, [1], { phone: "" }),
      request(order, [1], { phone: "", userId: stranger.id }),
      request({ ...order, id: randomUUID() }, [1]),
    ]);
    expect(wrong.map((result) => result.error?.message)).toEqual(
      wrong.map(() => UNKNOWN),
    );

    expect((await request(order, [1], { phone: "", userId: owner.id })).error).toBeNull();
  });

  it("nhận số điện thoại dạng +84", async () => {
    const variant = await createVariant();
    const order = await createOrder([{ variantId: variant, quantity: 1 }]);
    const phone = `+84 ${order.phone.slice(1)}`;
    expect((await request(order, [1], { phone })).error).toBeNull();
  });

  it("không nhận quá số đã mua, món của đơn khác, hay số lượng không hợp lệ", async () => {
    const variant = await createVariant();
    const item = [{ variantId: variant, quantity: 2 }];
    const order = await createOrder(item);
    const other = await createOrder(item);

    expect((await request(order, [3])).error?.message).toContain("vượt quá số lượng");
    expect((await request({ ...order, items: other.items }, [1])).error?.message).toContain(
      "Món không thuộc đơn",
    );
    expect((await request(order, [-1])).error?.message).toContain("không hợp lệ");
    expect((await request(order, [])).error?.message).toContain("ít nhất một món");
  });

  it("5 yêu cầu gửi cùng lúc chỉ tạo một, bị từ chối rồi thì gửi lại được", async () => {
    const variant = await createVariant();
    const order = await createOrder([{ variantId: variant, quantity: 1 }]);
    const results = await Promise.all(Array.from({ length: 5 }, () => request(order, [1])));
    const created = results.filter((result) => !result.error);
    expect(created).toHaveLength(1);

    const { id } = created[0].data as unknown as { id: string };
    expect((await review(id, "tu_choi")).error?.message).toContain("lý do từ chối");
    expect((await review(id, "tu_choi", "Hết hạn bảo hành")).error).toBeNull();
    expect((await review(id, "da_duyet")).error?.message).toContain("không còn ở trạng thái");
    expect((await request(order, [1])).error).toBeNull();
  });
});

describe("nhận lại hàng", () => {
  it("hai người bấm cùng lúc chỉ cộng tồn một lần, trả hết thì đơn chuyển đổi trả", async () => {
    const variant = await createVariant(10);
    const order = await createOrder([{ variantId: variant, quantity: 2 }]);
    await expectStock(variant, 8);
    const id = await requestOk(order, [2]);

    expect((await receive(id)).error?.message).toContain("chờ nhận hàng");
    await review(id, "da_duyet");
    const results = await Promise.all([receive(id), receive(id)]);
    expect(results.filter((result) => !result.error)).toHaveLength(1);
    await expectStock(variant, 10);
    expect(await orderStatus(order.id)).toBe("doi_tra");

    const { data } = await service
      .from("order_events")
      .select("from_status, to_status, created_by")
      .eq("order_id", order.id)
      .eq("to_status", "doi_tra");
    expect(data).toEqual([
      { from_status: "hoan_tat", to_status: "doi_tra", created_by: staff.id },
    ]);
  });

  it("hàng hỏng được ghi lại nhưng không cộng tồn", async () => {
    const variant = await createVariant(10);
    const order = await createOrder([{ variantId: variant, quantity: 3 }]);
    const id = await returned(order, [3], 1);
    await expectStock(variant, 9);
    const { data } = await service
      .from("return_items")
      .select("restock_quantity, damaged_quantity")
      .eq("return_request_id", id);
    expect(data).toEqual([{ restock_quantity: 2, damaged_quantity: 1 }]);
  });

  it("trả một phần thì đơn giữ hoàn tất, lần sau chỉ trả được phần còn lại", async () => {
    const [first, second] = [await createVariant(5), await createVariant(5)];
    const order = await createOrder([
      { variantId: first, quantity: 2 },
      { variantId: second, quantity: 1 },
    ]);
    const id = await returned(order, [1, 1]);
    expect(await orderStatus(order.id)).toBe("hoan_tat");
    expect((await request(order, [1])).error?.message).toContain("chưa xử lý xong");
    expect((await refund(id, 0)).error).toBeNull();

    expect((await request(order, [2])).error?.message).toContain("vượt quá số lượng");
    await returned(order, [1]);
    expect(await orderStatus(order.id)).toBe("doi_tra");
    await expectStock(first, 5);
    await expectStock(second, 5);
  });
});

describe("hoàn tiền", () => {
  it("chỉ sau khi nhận hàng, không quá mức, không đụng tồn, chỉ một lần", async () => {
    const variant = await createVariant(10);
    const order = await createOrder([{ variantId: variant, quantity: 1 }], {
      shippingFee: 30_000,
    });
    const id = await requestOk(order, [1]);
    await review(id, "da_duyet");
    expect((await refund(id, 1)).error?.message).toContain("đã nhận lại hàng");
    await receive(id);
    expect((await refund(id, 1_030_001)).error?.message).toContain("vượt quá giá trị");
    expect((await refund(id, 1_030_000)).error).toBeNull();
    expect((await refund(id, 1)).error).not.toBeNull();
    await expectStock(variant, 10);
  });

  it("trả làm hai lần thì phí giao chỉ hoàn một lần, trang quản trị báo đúng mức", async () => {
    const variant = await createVariant(10);
    const order = await createOrder([{ variantId: variant, quantity: 2 }], {
      shippingFee: 30_000,
    });
    const first = await returned(order, [1]);
    // Hoàn 20.000 trong 30.000 phí giao ở lần đầu.
    expect((await refund(first, 1_020_000)).error).toBeNull();

    const second = await returned(order, [1]);
    const detail = await getAdminReturnDetail(staff.client, () => service, second);
    expect(detail.ok && detail.request.maxRefundable).toBe(1_010_000);
    expect((await refund(second, 1_010_001)).error?.message).toContain("vượt quá giá trị");
    expect((await refund(second, 1_010_000)).error).toBeNull();
  });
});

describe("quyền", () => {
  it("khách không gọi được hàm, không đọc được bảng, không giả làm nhân viên", async () => {
    const variant = await createVariant();
    const order = await createOrder([{ variantId: variant, quantity: 1 }], {
      userId: owner.id,
    });
    const id = await requestOk(order, [1]);

    for (const client of [anon, owner.client]) {
      expect((await request(order, [1], {}, client)).error?.code).toBe("42501");
      for (const table of ["return_requests", "return_items"] as const) {
        expect((await client.from(table).select("id")).error?.code).toBe("42501");
      }
      const call = await client.rpc("review_return", {
        p_return_id: id,
        p_decision: "da_duyet",
        p_note: null,
        p_staff: staff.id,
      });
      expect(call.error?.code).toBe("42501");
    }

    expect((await review(id, "da_duyet", null, owner.id)).error?.code).toBe("42501");
    await review(id, "da_duyet");
    expect((await receive(id, 0, owner.id)).error?.code).toBe("42501");
    await receive(id);
    expect((await refund(id, 0, owner.id)).error?.code).toBe("42501");
    await expect(
      listAdminReturns(owner.client, () => service, {}),
    ).rejects.toThrow();
  });

  it("ảnh chỉ nhân viên mở được bằng link có hạn, file giả ảnh bị từ chối", async () => {
    const orderId = randomUUID();
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const html = new TextEncoder().encode("<script>alert(1)</script>");
    expect(await uploadReturnPhotos(service, orderId, [{ bytes: png }, { bytes: html }])).toMatchObject({ ok: false });
    const files = await service.storage.from(RETURN_PHOTO_BUCKET).list(orderId);
    expect(files.data).toEqual([]);

    const upload = await uploadReturnPhotos(service, orderId, [{ bytes: png }]);
    if (!upload.ok) throw new Error(upload.error);
    const [path] = upload.paths;
    try {
      for (const client of [anon, owner.client]) {
        const bucket = client.storage.from(RETURN_PHOTO_BUCKET);
        expect((await bucket.download(path)).error).not.toBeNull();
        expect((await bucket.createSignedUrl(path, 60)).error).not.toBeNull();
        expect((await bucket.upload(`${orderId}/x.png`, png, { contentType: "image/png" })).error).not.toBeNull();
      }
      const { data } = service.storage.from(RETURN_PHOTO_BUCKET).getPublicUrl(path);
      expect((await fetch(data.publicUrl)).ok).toBe(false);
      const signed = await service.storage.from(RETURN_PHOTO_BUCKET).createSignedUrl(path, 60);
      expect((await fetch(signed.data!.signedUrl)).ok).toBe(true);
    } finally {
      await service.storage.from(RETURN_PHOTO_BUCKET).remove([path]);
    }
  });
});

it("trang của khách thấy đúng món còn trả được, không lộ số điện thoại", async () => {
  const variant = await createVariant();
  const order = await createOrder([{ variantId: variant, quantity: 2 }]);
  await returned(order, [1]);
  const page = await loadCustomerReturnPage(service, order.id);
  expect(page?.items).toMatchObject([{ remainingQuantity: 1, isKenSao: true }]);
  expect(page?.requests).toMatchObject([{ status: "da_nhan_hang" }]);
  expect(JSON.stringify(page)).not.toContain(order.phone);
  expect(await loadCustomerReturnPage(service, "khong-phai-ma")).toBeNull();
});
