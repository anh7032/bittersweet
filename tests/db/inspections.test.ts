import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import {
  createInspection,
  deleteInspection,
  INSPECTION_CLOSED_ERROR,
  INSPECTION_PHOTO_ERROR,
  listInspections,
  loadInspection,
  loadInspectionSubject,
} from "@/lib/inspection-service";
import { INSPECTION_TEMPLATES } from "@/lib/inspections";
import { MEDIA_BUCKET } from "@/lib/media";

type Client = SupabaseClient<Database>;

const suffix = randomUUID().slice(0, 8).toUpperCase();
const BUYER = { name: `Người Mua ${suffix}`, phone: "0901234567", address: `12 Đường Bí Mật ${suffix}` };
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
const userIds: string[] = [];
let service: Client;
let anon: Client;
let staff: Client;
let customer: Client;
let categoryId = "";
let productId = "";
let variantId = "";
let orderId = "";
let itemId = "";
const getService = () => service;

function must<T>({ data, error }: { data: T; error: unknown }): NonNullable<T> {
  if (error || !data) throw new Error("Không tạo được dữ liệu thử", { cause: error });
  return data;
}

const values = (patch = {}) => ({
  kind: "ken_sao",
  answers: Object.fromEntries(
    INSPECTION_TEMPLATES.ken_sao.map(({ key, unit }) => [key, unit ? "5" : "dat"]),
  ),
  note: "Đã lau dầu",
  inspectorName: "Minh",
  ...patch,
});
const create = (photos: Uint8Array[] = [], client = staff, patch = {}) =>
  createInspection(client, getService, itemId, values(patch), photos);
const files = async (id: string) =>
  must(await service.storage.from(MEDIA_BUCKET).list(`phieu-kiem/${id}`));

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
  const connect = (key: string): Client =>
    createClient<Database>(read("API_URL"), read(key), { auth: { persistSession: false } });
  service = connect("SERVICE_ROLE_KEY");
  anon = connect("ANON_KEY");

  const signUp = async (role: "khach" | "nhan_vien") => {
    const client = connect("ANON_KEY");
    const { user } = must(
      await client.auth.signUp({
        email: `t52-${role}-${suffix.toLowerCase()}@vidu.test`,
        password: "matkhau123",
      }),
    );
    userIds.push(user!.id);
    if (role !== "khach") {
      const { error } = await service.from("profiles").update({ role }).eq("id", user!.id);
      expect(error).toBeNull();
    }
    return { client, id: user!.id };
  };
  const member = await signUp("nhan_vien");
  staff = member.client;
  customer = (await signUp("khach")).client;

  categoryId = must(
    await service.from("categories").insert({ name: `T52 ${suffix}`, slug: `t52-${suffix.toLowerCase()}`, sort_order: 999 }).select("id").single(),
  ).id;
  productId = must(
    await service.from("products").insert({ category_id: categoryId, name: `Sáo cũ ${suffix}`, slug: `t52-${suffix.toLowerCase()}`, price: 500_000, status: "published" }).select("id").single(),
  ).id;
  variantId = must(
    await service.rpc("create_unit", {
      p_product_id: productId, p_serial: `T52-${suffix}`, p_price: 500_000, p_weight_grams: null, p_condition: "Không xước", p_actor_id: member.id,
    }),
  );
  must(
    await service.rpc("create_order", {
      p_idempotency_key: randomUUID(), p_payment_method: "cod", p_items: [{ variantId, quantity: 1 }],
    }),
  );
  const item = must(await service.from("order_items").select("id, order_id").eq("variant_id", variantId).single());
  itemId = item.id;
  orderId = item.order_id;
  const { error } = await service
    .from("orders")
    .update({ recipient_name: BUYER.name, recipient_phone: BUYER.phone, address: BUYER.address, delivery: "hcm" })
    .eq("id", orderId);
  expect(error).toBeNull();
});

afterAll(async () => {
  const { data } = await service.from("inspections").select("photo_paths").eq("order_item_id", itemId);
  const paths = (data ?? []).flatMap((row) => row.photo_paths);
  if (paths.length > 0) await service.storage.from(MEDIA_BUCKET).remove(paths);
  await service.from("stock_moves").delete().eq("variant_id", variantId);
  await service.from("order_items").delete().eq("order_id", orderId);
  await service.from("orders").delete().eq("id", orderId);
  await service.from("products").delete().eq("id", productId);
  await service.from("categories").delete().eq("id", categoryId);
  for (const id of userIds) await service.auth.admin.deleteUser(id);
});

describe("phiếu kiểm", () => {
  it("lấy tên và seri từ đơn, mã ngẫu nhiên, không lộ người mua hay mã đơn", async () => {
    expect(await loadInspectionSubject(staff, getService, itemId)).toMatchObject({
      open: true, serial: `T52-${suffix}`, categorySlug: `t52-${suffix.toLowerCase()}`,
    });
    const created = await create([JPEG, JPEG]);
    if (!created.ok) throw new Error(created.error);
    // uuid bản 4: 122 bit ngẫu nhiên, không theo thứ tự.
    expect(created.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

    const sheet = await loadInspection(service, created.id);
    expect(sheet).toMatchObject({
      productName: `Sáo cũ ${suffix}`, serial: `T52-${suffix}`, inspectorName: "Minh", note: "Đã lau dầu",
    });
    expect(sheet?.photos).toHaveLength(2);
    const order = must(await service.from("orders").select("code").eq("id", orderId).single());
    const text = JSON.stringify(sheet);
    for (const secret of [BUYER.name, BUYER.phone, BUYER.address, order.code, orderId, itemId]) {
      expect(text).not.toContain(secret);
    }
  });

  it("khách không lập, không xóa và không liệt kê được phiếu", async () => {
    const created = await create();
    if (!created.ok) throw new Error(created.error);
    await expect(create([], customer)).rejects.toThrow();
    await expect(deleteInspection(customer, getService, created.id)).rejects.toThrow();
    await expect(listInspections(customer, getService)).rejects.toThrow();
    for (const client of [anon, customer]) {
      expect((await client.from("inspections").select("id")).error).not.toBeNull();
      expect((await client.from("inspections").delete().eq("id", created.id)).error).not.toBeNull();
    }
    // Phiếu đã lập thì server cũng không sửa được.
    expect((await service.from("inspections").update({ note: "Sửa" }).eq("id", created.id)).error).not.toBeNull();
  });

  it("mã sai hoặc không có thì không ra phiếu", async () => {
    expect(await loadInspection(service, "1")).toBeNull();
    expect(await loadInspection(service, randomUUID())).toBeNull();
  });

  it("thiếu kết quả, sai loại file hoặc quá 3 ảnh thì không lưu gì", async () => {
    const count = async () => (await listInspections(staff, getService, { orderId })).length;
    const before = await count();
    expect(before).toBeGreaterThan(0);
    expect(await listInspections(staff, getService, { orderId: randomUUID() })).toEqual([]);
    expect(await create([], staff, { answers: {} })).toMatchObject({ ok: false, fieldErrors: { hoi: expect.any(String) } });
    const svg = new TextEncoder().encode("<svg></svg>");
    for (const photos of [[svg], [JPEG, JPEG, JPEG, JPEG]]) {
      expect(await create(photos)).toMatchObject({ ok: false, fieldErrors: { photos: INSPECTION_PHOTO_ERROR } });
    }
    expect(await count()).toBe(before);
  });

  it("xóa phiếu thì mã hết mở được và ảnh cũng mất", async () => {
    const created = await create([JPEG]);
    if (!created.ok) throw new Error(created.error);
    expect(await files(created.id)).toHaveLength(1);
    expect(await deleteInspection(staff, getService, created.id)).toBe(true);
    expect(await loadInspection(service, created.id)).toBeNull();
    expect(await files(created.id)).toHaveLength(0);
    expect(await deleteInspection(staff, getService, created.id)).toBe(false);
  });

  it("đơn đã giao đi thì không lập phiếu mới", async () => {
    await service.from("orders").update({ status: "dang_giao" }).eq("id", orderId);
    expect(await create()).toEqual({ ok: false, error: INSPECTION_CLOSED_ERROR });
    await service.from("orders").update({ status: "da_xac_nhan" }).eq("id", orderId);
  });
});
