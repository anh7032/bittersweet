import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteAdminVariant, getAdminProductDetail } from "@/lib/admin-products";
import { createAdminUnit, SERIAL_TAKEN_MESSAGE, updateAdminUnit } from "@/lib/admin-units";
import type { Database } from "@/lib/database.types";
import {
  MEDIA_BUCKET,
  MEDIA_VARIANT_NOT_FOUND_MESSAGE,
  SELF_SHOT_AUTHOR,
  SELF_SHOT_LICENSE,
  SELF_SHOT_SOURCE,
  uploadAdminMedia,
} from "@/lib/media";
import { loadProduct } from "@/lib/products";

type Client = SupabaseClient<Database>;

const suffix = randomUUID().slice(0, 8).toUpperCase();
const slug = `t51-${suffix.toLowerCase()}`;
const userIds: string[] = [];
const productIds: string[] = [];
let service: Client;
let anon: Client;
let staff: Client;
let staffId = "";
let customer: Client;
let categoryId = "";
const getService = () => service;

function must<T>({ data, error }: { data: T; error: unknown }): NonNullable<T> {
  if (error || !data) throw new Error("Không tạo được dữ liệu thử", { cause: error });
  return data;
}

const input = (serial: string, patch: Record<string, unknown> = {}) => ({
  productId: productIds[0],
  serial: `${serial}-${suffix}`,
  price: "5000000",
  weight: "3,6",
  condition: "Xước 2 cm ở lưng",
  ...patch,
});

async function addUnit(serial: string): Promise<string> {
  const result = await createAdminUnit(staff, getService, input(serial));
  if (!result.ok || !result.id) throw new Error("Không thêm được món thử");
  return result.id;
}

const order = (variantId: string, quantity = 1) =>
  service.rpc("create_order", {
    p_idempotency_key: randomUUID(),
    p_payment_method: "cod",
    p_items: [{ variantId, quantity }],
  });

const stockOf = async (id: string) =>
  must(await service.from("variants").select("stock, reserved").eq("id", id).single());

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
  const connect = (key: string): Client =>
    createClient<Database>(read("API_URL"), read(key), { auth: { persistSession: false } });
  service = connect("SERVICE_ROLE_KEY");
  anon = connect("ANON_KEY");

  const signUp = async (role: "khach" | "nhan_vien") => {
    const client = connect("ANON_KEY");
    const { user } = must(
      await client.auth.signUp({
        email: `t51-${role}-${suffix.toLowerCase()}@vidu.test`,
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
  ({ client: staff, id: staffId } = await signUp("nhan_vien"));
  ({ client: customer } = await signUp("khach"));

  categoryId = must(
    await service
      .from("categories")
      .insert({ name: `T51 ${suffix}`, slug: `dm-${slug}`, sort_order: 999 })
      .select("id")
      .single(),
  ).id;
  for (const [index, state] of (["published", "draft"] as const).entries()) {
    productIds.push(
      must(
        await service
          .from("products")
          .insert({
            category_id: categoryId,
            name: `Guitar cũ ${suffix}`,
            slug: index === 0 ? slug : `${slug}-nhap`,
            price: 5_000_000,
            status: state,
          })
          .select("id")
          .single(),
      ).id,
    );
  }
});

afterAll(async () => {
  const { data: variants } = await service.from("variants").select("id").in("product_id", productIds);
  const ids = (variants ?? []).map(({ id }) => id);
  const { data: items } = await service.from("order_items").select("order_id").in("variant_id", ids);
  const orderIds = (items ?? []).map((item) => item.order_id);
  await service.from("stock_moves").delete().in("variant_id", ids);
  await service.from("order_items").delete().in("order_id", orderIds);
  await service.from("orders").delete().in("id", orderIds);
  await service.from("products").delete().in("id", productIds);
  await service.from("categories").delete().eq("id", categoryId);
  for (const id of userIds) await service.auth.admin.deleteUser(id);
});

describe("một seri chỉ bán được một lần", () => {
  it("nhiều người đặt cùng lúc thì chỉ một đơn được nhận", async () => {
    const id = await addUnit("DUA");
    const results = await Promise.all(Array.from({ length: 6 }, () => order(id)));
    expect(results.filter(({ error }) => !error)).toHaveLength(1);
    expect(await stockOf(id)).toEqual({ stock: 0, reserved: 1 });
    expect((await order(id)).error).not.toBeNull();
  });

  it("không đặt được 2 cái, không nhập kho thêm được, kể cả khi đang giữ cho đơn", async () => {
    const id = await addUnit("KHO");
    expect((await order(id, 2)).error).not.toBeNull();

    const restock = () =>
      service.rpc("restock_variant", { p_variant_id: id, p_quantity: 1, p_actor_id: staffId });
    expect((await restock()).error?.message).toContain("chỉ có đúng một cái");
    expect((await order(id)).error).toBeNull();
    expect((await restock()).error?.message).toContain("chỉ có đúng một cái");
    const count = await service.rpc("stocktake_variant", {
      p_variant_id: id,
      p_counted: 2,
      p_actor_id: staffId,
      p_note: "Đếm nhầm",
    });
    expect(count.error?.message).toContain("chỉ có đúng một cái");
    expect(await stockOf(id)).toEqual({ stock: 0, reserved: 1 });
  });

  it("số seri không trùng nhau, gõ chữ thường vẫn nhận ra", async () => {
    await addUnit("TRUNG");
    const again = await createAdminUnit(staff, getService, input("trung"));
    expect(again).toMatchObject({ ok: false, fieldErrors: { serial: SERIAL_TAKEN_MESSAGE } });
  });
});

describe("thêm, sửa và xem món", () => {
  it("nhập kho 1 cái có ghi sổ, khách đọc được đủ thông tin", async () => {
    const id = await addUnit("XEM");
    const moves = must(
      await service.from("stock_moves").select("quantity, reason, created_by").eq("variant_id", id),
    );
    expect(moves).toEqual([{ quantity: 1, reason: "nhap_hang", created_by: staffId }]);

    const product = await loadProduct(slug);
    expect(product?.variants.find((variant) => variant.id === id)).toMatchObject({
      name: `Seri XEM-${suffix}`,
      stock: 1,
      unit: { serial: `XEM-${suffix}`, weightGrams: 3600, condition: "Xước 2 cm ở lưng" },
    });
  });

  it("sửa seri thì tên và SKU đổi theo; tên đã đặt riêng thì giữ", async () => {
    const id = await addUnit("SAI");
    const read = async () =>
      must(await service.from("variants").select("name, sku, units(serial, weight_grams)").eq("id", id).single());

    const fix = { ...input("DUNG", { weight: "" }), variantId: id };
    expect(await updateAdminUnit(staff, getService, fix)).toMatchObject({ ok: true });
    expect(await read()).toEqual({
      name: `Seri DUNG-${suffix}`,
      sku: `DUNG-${suffix}`,
      units: { serial: `DUNG-${suffix}`, weight_grams: null },
    });

    await service.from("variants").update({ name: "Cây đời 1978" }).eq("id", id);
    await updateAdminUnit(staff, getService, { ...fix, serial: `LAN3-${suffix}` });
    expect(await read()).toMatchObject({ name: "Cây đời 1978", sku: `LAN3-${suffix}` });

    // Mã biến thể đi kèm sai sản phẩm thì không sửa được.
    expect(
      await updateAdminUnit(staff, getService, { ...fix, productId: productIds[1] }),
    ).toMatchObject({ ok: false });
  });

  it("thiếu thông tin thì báo dưới từng ô", async () => {
    const result = await createAdminUnit(staff, getService, {
      productId: productIds[0], serial: "có dấu", price: "abc", weight: "nặng", condition: " ",
    });
    expect(result.ok ? [] : Object.keys(result.fieldErrors ?? {}).sort()).toEqual([
      "condition", "price", "serial", "weight",
    ]);
  });
});

describe("phân quyền", () => {
  it("khách không thêm, sửa hay gọi thẳng hàm được", async () => {
    const id = await addUnit("QUYEN");
    await expect(createAdminUnit(customer, getService, input("HACK"))).rejects.toThrow();
    await expect(
      updateAdminUnit(customer, getService, { ...input("HACK"), variantId: id }),
    ).rejects.toThrow();

    for (const client of [anon, customer]) {
      expect((await client.from("units").update({ condition: "Mới tinh" }).eq("variant_id", id)).error).not.toBeNull();
      expect((await client.from("units").delete().eq("variant_id", id)).error).not.toBeNull();
      expect(
        (await client.rpc("create_unit", {
          p_product_id: productIds[0], p_serial: `X-${suffix}`, p_price: 1, p_weight_grams: null, p_condition: "x", p_actor_id: staffId,
        })).error,
      ).not.toBeNull();
      expect(
        (await client.rpc("update_unit", {
          p_product_id: productIds[0], p_variant_id: id, p_serial: `X-${suffix}`, p_weight_grams: null, p_condition: "x",
        })).error,
      ).not.toBeNull();
    }
  });

  it("món đã ẩn hoặc của sản phẩm nháp thì khách không đọc được", async () => {
    const hidden = await addUnit("AN");
    await service.from("variants").update({ is_active: false }).eq("id", hidden);
    const draft = await createAdminUnit(staff, getService, input("NHAP", { productId: productIds[1] }));
    expect(draft.ok).toBe(true);
    const { data, error } = await anon
      .from("units")
      .select("serial")
      .in("serial", [`AN-${suffix}`, `NHAP-${suffix}`]);
    expect(error).toBeNull();
    expect(data).toEqual([]);

    const detail = await getAdminProductDetail(staff, getService, productIds[1]);
    expect(detail.ok && detail.product.variants[0].unit?.serial).toBe(`NHAP-${suffix}`);
  });
});

describe("ảnh riêng của biến thể", () => {
  const upload = (productId: string, variantId: string) =>
    uploadAdminMedia(staff, getService, productId, {
      bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]),
      metadata: {
        alt: "Vết xước ở lưng",
        sourceUrl: SELF_SHOT_SOURCE,
        author: SELF_SHOT_AUTHOR,
        license: SELF_SHOT_LICENSE,
      },
      variantId,
    });

  it("gắn đúng biến thể, từ chối biến thể của sản phẩm khác, xóa biến thể thì dọn file", async () => {
    const { id } = must(
      await service
        .from("variants")
        .insert({ product_id: productIds[0], name: "Tạm", sku: `TAM-${suffix}`, price: 1 })
        .select("id")
        .single(),
    );
    for (const [product, variant] of [[productIds[1], id], [productIds[0], "khong-phai-ma"]]) {
      expect(await upload(product, variant)).toMatchObject({ ok: false, error: MEDIA_VARIANT_NOT_FOUND_MESSAGE });
    }

    expect(await upload(productIds[0], id)).toMatchObject({ ok: true });
    const media = must(await service.from("media").select("variant_id").eq("product_id", productIds[0]));
    expect(media).toEqual([{ variant_id: id }]);
    const files = async () => must(await service.storage.from(MEDIA_BUCKET).list(productIds[0]));
    expect(await files()).toHaveLength(1);

    expect(await deleteAdminVariant(staff, getService, productIds[0], id)).toEqual({ ok: true });
    expect(await files()).toHaveLength(0);
  });
});
