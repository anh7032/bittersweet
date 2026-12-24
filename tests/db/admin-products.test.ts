import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  createProductAction,
  createVariantAction,
  deleteProductAction,
  deleteVariantAction,
  setProductStatusAction,
  setVariantActiveAction,
  updateProductAction,
  updateVariantAction,
} from "@/app/admin/san-pham/actions";
import { AdminAccessError } from "@/lib/admin";
import {
  createAdminProduct,
  createAdminVariant,
  deleteAdminProduct,
  getAdminProductDetail,
  listAdminProducts,
  PRODUCT_HAS_ORDERS_DELETE_MESSAGE,
  updateAdminVariant,
  VARIANT_HAS_ORDERS_DELETE_MESSAGE,
} from "@/lib/admin-products";
import type { Database } from "@/lib/database.types";

let activeServerClient: SupabaseClient<Database> | null = null;
let serviceClient: SupabaseClient<Database> | null = null;
const serviceFactoryCalls = vi.hoisted(() => ({ count: 0 }));
const redirectMock = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => activeServerClient,
  createServiceSupabaseClient: () => {
    serviceFactoryCalls.count += 1;
    if (!serviceClient) {
      throw new Error("Thiếu service client");
    }
    return serviceClient;
  },
}));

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
  const status =
    process.env.API_URL && process.env.ANON_KEY && process.env.SERVICE_ROLE_KEY
      ? {}
      : readStatusEnv();
  const get = (key: "API_URL" | "ANON_KEY" | "SERVICE_ROLE_KEY") =>
    (process.env[key] ?? (status as Record<string, string>)[key] ?? "").replace(
      /^"|"$/g,
      "",
    );
  const apiUrl = get("API_URL");
  const anonKey = get("ANON_KEY");
  const serviceRoleKey = get("SERVICE_ROLE_KEY");
  if (!apiUrl || !anonKey || !serviceRoleKey) {
    throw new Error("Thiếu env Supabase local");
  }
  return { apiUrl, anonKey, serviceRoleKey };
}

function makeForm(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) {
    fd.set(k, v);
  }
  return fd;
}

const TEST_PASSWORD = "matkhau123";
let apiUrl = "";
let anonKey = "";
let suffix = "";
let categoryId = "";
const createdUserIds: string[] = [];
const createdProductIds: string[] = [];
const createdOrderIds: string[] = [];

function createAuthClient(): SupabaseClient<Database> {
  const values = new Map<string, string>();
  return createClient<Database>(apiUrl, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => {
          values.set(key, value);
        },
        removeItem: (key) => {
          values.delete(key);
        },
      },
    },
  });
}

async function createUser(role: "khach" | "nhan_vien" | "chu_tiem") {
  const email = `t41-${role}-${randomUUID().slice(0, 8)}@vidu.test`;
  const client = createAuthClient();
  const { data, error } = await client.auth.signUp({
    email,
    password: TEST_PASSWORD,
  });
  expect(error).toBeNull();
  const userId = data.user!.id;
  createdUserIds.push(userId);
  if (role !== "khach") {
    const { error: roleErr } = await serviceClient!
      .from("profiles")
      .update({ role })
      .eq("id", userId);
    expect(roleErr).toBeNull();
  }
  return { userId, client };
}

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  suffix = randomUUID().slice(0, 8);
  serviceClient = createClient<Database>(apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: cat, error: catErr } = await serviceClient
    .from("categories")
    .insert({ name: `Danh mục T41 ${suffix}`, slug: `dm-t41-${suffix}` })
    .select("id")
    .single();
  expect(catErr).toBeNull();
  categoryId = cat!.id;
});

afterAll(async () => {
  if (createdOrderIds.length > 0) {
    await serviceClient!.from("stock_moves").delete().in("order_id", createdOrderIds);
    await serviceClient!.from("order_items").delete().in("order_id", createdOrderIds);
    await serviceClient!.from("orders").delete().in("id", createdOrderIds);
  }
  if (createdProductIds.length > 0) {
    await serviceClient!.from("products").delete().in("id", createdProductIds);
  }
  if (categoryId) {
    await serviceClient!.from("categories").delete().eq("id", categoryId);
  }
  for (const id of createdUserIds) {
    await serviceClient!.auth.admin.deleteUser(id);
  }
});

describe("phân quyền server action quản lý sản phẩm", () => {
  it("khách và người chưa đăng nhập gọi thẳng từng server action đều bị từ chối", async () => {
    const fakeProd = "11111111-1111-4111-8111-111111111111";
    const fakeVar = "22222222-2222-4222-8222-222222222222";
    const customer = await createUser("khach");

    for (const [client, reason] of [
      [createAuthClient(), "unauthenticated"],
      [customer.client, "forbidden"],
    ] as const) {
      activeServerClient = client;
      serviceFactoryCalls.count = 0;

      const actions = [
        () => createProductAction({ status: "idle" }, makeForm({ name: "X" })),
        () => updateProductAction(fakeProd, { status: "idle" }, makeForm({ name: "X" })),
        () => setProductStatusAction(fakeProd, "archived"),
        () => deleteProductAction(fakeProd),
        () => createVariantAction(fakeProd, { status: "idle" }, makeForm({ name: "V" })),
        () => updateVariantAction(fakeProd, fakeVar, { status: "idle" }, makeForm({ name: "V" })),
        () => setVariantActiveAction(fakeProd, fakeVar, false),
        () => deleteVariantAction(fakeProd, fakeVar),
      ];

      for (const run of actions) {
        await expect(run()).rejects.toSatisfy(
          (err) => err instanceof AdminAccessError && err.reason === reason,
        );
      }
      expect(serviceFactoryCalls.count).toBe(0);
    }
  });
});

describe("thêm, sửa, tìm, ẩn và bảo vệ sản phẩm có đơn", () => {
  it("biến thể mới luôn có tồn bằng 0 và không cho sửa stock/reserved", async () => {
    const staff = await createUser("nhan_vien");
    activeServerClient = staff.client;

    const prodRes = await createAdminProduct(staff.client, () => serviceClient!, {
      name: `Đàn tranh T41 ${suffix}`,
      slug: "",
      categoryId,
      brandId: "",
      description: "Mô tả thử T41",
      price: "3500000",
      status: "draft",
    });
    expect(prodRes.ok).toBe(true);
    if (!prodRes.ok || !prodRes.id) return;
    createdProductIds.push(prodRes.id);

    // Gửi kèm stock=99 qua FormData phải bị từ chối.
    const forgedVar = await createVariantAction(
      prodRes.id,
      { status: "idle" },
      makeForm({
        name: "Biến thể gian",
        sku: `T41-FORGED-${suffix}`,
        price: "3500000",
        stock: "99",
      }),
    );
    expect(forgedVar.status).toBe("error");

    const varRes = await createAdminVariant(staff.client, () => serviceClient!, {
      productId: prodRes.id,
      name: "Bản tiêu chuẩn",
      sku: `T41-STD-${suffix}`,
      color: "Gỗ hương",
      size: "17 dây",
      price: 3_500_000,
      isActive: true,
    });
    expect(varRes.ok).toBe(true);
    if (!varRes.ok || !varRes.id) return;

    const { data: vCreated } = await serviceClient!
      .from("variants")
      .select("stock, reserved")
      .eq("id", varRes.id)
      .single();
    expect(vCreated).toEqual({ stock: 0, reserved: 0 });

    // Giả lập nhập kho trực tiếp để kiểm cập nhật biến thể không chạm vào tồn.
    await serviceClient!
      .from("variants")
      .update({ stock: 5, reserved: 1 })
      .eq("id", varRes.id);

    const updRes = await updateAdminVariant(staff.client, () => serviceClient!, {
      productId: prodRes.id,
      variantId: varRes.id,
      name: "Bản nâng cấp",
      sku: `T41-STD-${suffix}`,
      color: "Gỗ hương",
      size: "17 dây",
      price: 3_800_000,
      isActive: true,
    });
    expect(updRes.ok).toBe(true);

    const { data: vAfter } = await serviceClient!
      .from("variants")
      .select("name, price, stock, reserved")
      .eq("id", varRes.id)
      .single();
    expect(vAfter).toEqual({
      name: "Bản nâng cấp",
      price: 3_800_000,
      stock: 5,
      reserved: 1,
    });

    // Tìm kiếm và lọc ở server.
    const found = await listAdminProducts(staff.client, () => serviceClient!, {
      q: "dan tranh",
      status: "draft",
      page: 1,
    });
    expect(found.ok).toBe(true);
    if (found.ok) {
      expect(found.items.some((i) => i.id === prodRes.id)).toBe(true);
    }

    // Trang vượt quá trang cuối quay về trang 1 thay vì báo lỗi.
    const beyond = await listAdminProducts(staff.client, () => serviceClient!, {
      q: "dan tranh",
      status: "draft",
      page: 999,
    });
    expect(beyond).toMatchObject({ ok: true, page: 1 });
  });

  it("sản phẩm đã có đơn không xóa được nhưng ẩn được; sản phẩm chưa có đơn xóa được", async () => {
    const owner = await createUser("chu_tiem");
    activeServerClient = owner.client;

    const prodWithOrder = await createAdminProduct(
      owner.client,
      () => serviceClient!,
      {
        name: `Guitar có đơn ${suffix}`,
        slug: `guitar-co-don-${suffix}`,
        categoryId,
        price: 2_000_000,
        status: "published",
      },
    );
    expect(prodWithOrder.ok).toBe(true);
    if (!prodWithOrder.ok || !prodWithOrder.id) return;
    createdProductIds.push(prodWithOrder.id);

    const vRes = await createAdminVariant(owner.client, () => serviceClient!, {
      productId: prodWithOrder.id,
      name: "Màu tự nhiên",
      sku: `T41-ORD-${suffix}`,
      price: 2_000_000,
      isActive: true,
    });
    expect(vRes.ok).toBe(true);
    if (!vRes.ok || !vRes.id) return;

    await serviceClient!.from("variants").update({ stock: 3 }).eq("id", vRes.id);

    const { data: orderData, error: orderErr } = await serviceClient!.rpc(
      "create_order",
      {
        p_idempotency_key: `t41-idem-${suffix}`,
        p_payment_method: "cod",
        p_items: [{ variantId: vRes.id, quantity: 1 }],
      },
    );
    expect(orderErr).toBeNull();
    const orderId = (orderData as { id: string }).id;
    createdOrderIds.push(orderId);

    const detail = await getAdminProductDetail(
      owner.client,
      () => serviceClient!,
      prodWithOrder.id,
    );
    expect(detail.ok).toBe(true);
    if (detail.ok) {
      expect(detail.product.hasOrders).toBe(true);
    }

    const delProdRes = await deleteProductAction(prodWithOrder.id);
    expect(delProdRes).toEqual({
      ok: false,
      error: PRODUCT_HAS_ORDERS_DELETE_MESSAGE,
    });

    const delVarRes = await deleteVariantAction(prodWithOrder.id, vRes.id);
    expect(delVarRes).toEqual({
      ok: false,
      error: VARIANT_HAS_ORDERS_DELETE_MESSAGE,
    });

    // Vẫn còn trong database và ẩn được.
    const hideRes = await setProductStatusAction(prodWithOrder.id, "archived");
    expect(hideRes.ok).toBe(true);
    const { data: archived } = await serviceClient!
      .from("products")
      .select("status")
      .eq("id", prodWithOrder.id)
      .single();
    expect(archived?.status).toBe("archived");

    // Sản phẩm chưa có đơn xóa được.
    const cleanProd = await createAdminProduct(
      owner.client,
      () => serviceClient!,
      {
        name: `Nháp xóa được ${suffix}`,
        slug: `nhap-xoa-duoc-${suffix}`,
        categoryId,
        price: 500_000,
        status: "draft",
      },
    );
    expect(cleanProd.ok).toBe(true);
    if (!cleanProd.ok || !cleanProd.id) return;

    const delClean = await deleteAdminProduct(
      owner.client,
      () => serviceClient!,
      cleanProd.id,
    );
    expect(delClean.ok).toBe(true);
  });
});
