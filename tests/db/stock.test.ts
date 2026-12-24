import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { restockAction, stocktakeAction } from "@/app/admin/kho/actions";
import AdminKhoPage from "@/app/admin/kho/page";
import { AdminAccessError } from "@/lib/admin";
import type { Database } from "@/lib/database.types";
import {
  INITIAL_STOCK_FORM_STATE,
  loadWarehouse,
  LOW_STOCK_THRESHOLD,
  parseWarehouseFilters,
} from "@/lib/stock";

let activeServerClient: SupabaseClient<Database> | null = null;
let serviceClient: SupabaseClient<Database> | null = null;

const redirectMock = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);
const revalidatePathMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => activeServerClient,
  createServiceSupabaseClient: () => {
    if (!serviceClient) {
      throw new Error("Thiếu service client trong test");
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

const TEST_PASSWORD = "matkhau123";
const PLACEHOLDER_VARIANT = "11111111-1111-4111-8111-111111111111";

let apiUrl = "";
let anonKey = "";
let suffix = "";
let categoryId = "";
const createdUserIds: string[] = [];
const productIds: string[] = [];
const variantIds: string[] = [];
const orderIds = new Set<string>();

type TestUser = {
  email: string;
  userId: string;
  client: SupabaseClient<Database>;
};

let staff: TestUser;
let owner: TestUser;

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

async function createUserWithRole(
  role: "khach" | "nhan_vien" | "chu_tiem",
  fullName?: string,
): Promise<TestUser> {
  const email = `kho-test-${role}-${randomUUID().slice(0, 8)}@vidu.test`;
  const client = createAuthClient();
  const { data, error } = await client.auth.signUp({
    email,
    password: TEST_PASSWORD,
    ...(fullName ? { options: { data: { full_name: fullName } } } : {}),
  });
  expect(error).toBeNull();
  const userId = data.user!.id;
  createdUserIds.push(userId);

  if (role !== "khach") {
    const { error: updateError } = await serviceClient!
      .from("profiles")
      .update({ role })
      .eq("id", userId);
    expect(updateError).toBeNull();
  }

  return { email, userId, client };
}

async function createProductFixture(label: string): Promise<string> {
  const { data, error } = await serviceClient!
    .from("products")
    .insert({
      category_id: categoryId,
      name: `Sản phẩm ${label} ${suffix}`,
      slug: `kho-${label}-${suffix}-${randomUUID().slice(0, 6)}`,
      price: 2_000_000,
      status: "published",
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  productIds.push(data!.id);
  return data!.id;
}

async function createVariantFixture(options: {
  label: string;
  productId: string;
  stock: number;
  name?: string;
  sku?: string;
}): Promise<string> {
  const { label, productId, stock } = options;
  const { data, error } = await serviceClient!
    .from("variants")
    .insert({
      product_id: productId,
      name: options.name ?? `Biến thể ${label} ${suffix}`,
      sku: options.sku ?? `SKU-${label}-${suffix}`,
      price: 2_000_000,
      stock,
      reserved: 0,
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  const variantId = data!.id;
  variantIds.push(variantId);

  if (stock > 0) {
    // Tạo stock_moves ban đầu để invariant tổng stock_moves = stock đúng từ đầu.
    const { error: moveError } = await serviceClient!
      .from("stock_moves")
      .insert({
        variant_id: variantId,
        quantity: stock,
        reason: "kiem_kho",
        note: "Ghi nhận tồn ban đầu",
      });
    expect(moveError).toBeNull();
  }

  return variantId;
}

function formDataOf(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    formData.set(key, value);
  }
  return formData;
}

async function readVariant(id: string) {
  const { data, error } = await serviceClient!
    .from("variants")
    .select("stock, reserved")
    .eq("id", id)
    .single();
  expect(error).toBeNull();
  return data!;
}

async function readMoves(variantId: string) {
  const { data, error } = await serviceClient!
    .from("stock_moves")
    .select("id, quantity, reason, note, created_by, order_id")
    .eq("variant_id", variantId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  expect(error).toBeNull();
  return data ?? [];
}

async function sumMoves(variantId: string): Promise<number> {
  const moves = await readMoves(variantId);
  return moves.reduce((total, move) => total + move.quantity, 0);
}

async function expectInvariant(variantId: string) {
  const variant = await readVariant(variantId);
  expect(await sumMoves(variantId)).toBe(variant.stock);
}

async function reserveStock(
  variantId: string,
  quantity: number,
  paymentMethod: "cod" | "chuyen_khoan" = "cod",
) {
  const { data, error } = await serviceClient!.rpc("create_order", {
    p_idempotency_key: `kho-${randomUUID()}`,
    p_payment_method: paymentMethod,
    p_items: [{ variantId, quantity }],
  });
  expect(error).toBeNull();
  const result = data as { id: string };
  orderIds.add(result.id);
  return result;
}

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  suffix = randomUUID().slice(0, 8).toUpperCase();
  process.env.NEXT_PUBLIC_SUPABASE_URL = env.apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = env.anonKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = env.serviceRoleKey;

  serviceClient = createClient<Database>(apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: category, error: categoryError } = await serviceClient
    .from("categories")
    .insert({ name: "Danh mục kho", slug: `kho-${suffix}` })
    .select("id")
    .single();
  expect(categoryError).toBeNull();
  categoryId = category!.id;

  staff = await createUserWithRole("nhan_vien", "Nguyễn Nhân Viên");
  owner = await createUserWithRole("chu_tiem", "Trần Chủ Tiệm");
});

afterAll(async () => {
  if (!serviceClient) return;

  if (variantIds.length > 0) {
    await serviceClient.from("stock_moves").delete().in("variant_id", variantIds);
  }
  if (orderIds.size > 0) {
    const ids = [...orderIds];
    await serviceClient.from("stock_moves").delete().in("order_id", ids);
    await serviceClient.from("order_items").delete().in("order_id", ids);
    await serviceClient.from("orders").delete().in("id", ids);
  }
  if (variantIds.length > 0) {
    await serviceClient.from("variants").delete().in("id", variantIds);
  }
  if (productIds.length > 0) {
    await serviceClient.from("products").delete().in("id", productIds);
  }
  if (categoryId) {
    await serviceClient.from("categories").delete().eq("id", categoryId);
  }
  for (const id of createdUserIds) {
    await serviceClient.auth.admin.deleteUser(id);
  }
});

describe("phân quyền trang kho và server action (database local)", () => {
  it("khách chưa đăng nhập gọi thẳng action, loader đều bị từ chối và mở trang bị chuyển hướng", async () => {
    const guest = createAuthClient();
    activeServerClient = guest;

    await expect(
      restockAction(
        INITIAL_STOCK_FORM_STATE,
        formDataOf({
          variantId: PLACEHOLDER_VARIANT,
          quantity: "1",
          note: "",
        }),
      ),
    ).rejects.toBeInstanceOf(AdminAccessError);
    await expect(
      restockAction(
        INITIAL_STOCK_FORM_STATE,
        formDataOf({
          variantId: PLACEHOLDER_VARIANT,
          quantity: "1",
          note: "",
        }),
      ),
    ).rejects.toMatchObject({ reason: "unauthenticated" });
    await expect(
      stocktakeAction(
        INITIAL_STOCK_FORM_STATE,
        formDataOf({
          variantId: PLACEHOLDER_VARIANT,
          counted: "1",
          note: "Thử",
        }),
      ),
    ).rejects.toMatchObject({ reason: "unauthenticated" });

    const spyService = vi.fn(() => serviceClient!);
    await expect(
      loadWarehouse(guest, spyService, parseWarehouseFilters({})),
    ).rejects.toMatchObject({ reason: "unauthenticated" });
    expect(spyService).not.toHaveBeenCalled();

    await expect(
      AdminKhoPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("REDIRECT:/tai-khoan/dang-nhap?next=/admin/kho");
  });

  it("tài khoản khách gọi thẳng action, loader đều bị từ chối và mở trang bị chuyển hướng", async () => {
    const customer = await createUserWithRole("khach");
    activeServerClient = customer.client;

    await expect(
      restockAction(
        INITIAL_STOCK_FORM_STATE,
        formDataOf({
          variantId: PLACEHOLDER_VARIANT,
          quantity: "1",
          note: "",
        }),
      ),
    ).rejects.toMatchObject({ reason: "forbidden" });
    await expect(
      stocktakeAction(
        INITIAL_STOCK_FORM_STATE,
        formDataOf({
          variantId: PLACEHOLDER_VARIANT,
          counted: "1",
          note: "Thử",
        }),
      ),
    ).rejects.toMatchObject({ reason: "forbidden" });

    const spyService = vi.fn(() => serviceClient!);
    await expect(
      loadWarehouse(customer.client, spyService, parseWarehouseFilters({})),
    ).rejects.toMatchObject({ reason: "forbidden" });
    expect(spyService).not.toHaveBeenCalled();

    await expect(
      AdminKhoPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("REDIRECT:/tai-khoan?loi=khong-co-quyen");
  });

  it("chỉ service_role gọi được hàm SQL và actor phải là nhân viên hoặc chủ tiệm", async () => {
    const productId = await createProductFixture("rpc");
    const variantId = await createVariantFixture({
      label: "rpc",
      productId,
      stock: 5,
    });
    const customer = await createUserWithRole("khach");
    const anon = createClient<Database>(apiUrl, anonKey, {
      auth: { persistSession: false },
    });

    const anonRestock = await anon.rpc("restock_variant", {
      p_variant_id: variantId,
      p_quantity: 1,
      p_actor_id: staff.userId,
    });
    expect(anonRestock.error).not.toBeNull();

    const anonStocktake = await anon.rpc("stocktake_variant", {
      p_variant_id: variantId,
      p_counted: 6,
      p_actor_id: staff.userId,
      p_note: "Thử",
    });
    expect(anonStocktake.error).not.toBeNull();

    const customerRestock = await customer.client.rpc("restock_variant", {
      p_variant_id: variantId,
      p_quantity: 1,
      p_actor_id: staff.userId,
    });
    expect(customerRestock.error).not.toBeNull();

    const customerStocktake = await customer.client.rpc("stocktake_variant", {
      p_variant_id: variantId,
      p_counted: 6,
      p_actor_id: staff.userId,
      p_note: "Thử",
    });
    expect(customerStocktake.error).not.toBeNull();

    const badActorRestock = await serviceClient!.rpc("restock_variant", {
      p_variant_id: variantId,
      p_quantity: 1,
      p_actor_id: customer.userId,
    });
    expect(badActorRestock.error?.message).toContain(
      "không có quyền quản trị",
    );

    const missingActorRestock = await serviceClient!.rpc("restock_variant", {
      p_variant_id: variantId,
      p_quantity: 1,
      p_actor_id: randomUUID(),
    });
    expect(missingActorRestock.error?.message).toContain(
      "không có quyền quản trị",
    );

    const badActorStocktake = await serviceClient!.rpc("stocktake_variant", {
      p_variant_id: variantId,
      p_counted: 6,
      p_actor_id: customer.userId,
      p_note: "Thử",
    });
    expect(badActorStocktake.error?.message).toContain(
      "không có quyền quản trị",
    );

    expect(await readVariant(variantId)).toEqual({ stock: 5, reserved: 0 });
    expect(await sumMoves(variantId)).toBe(5);
  });
});

describe("nhập hàng và kiểm kho qua server action (database local)", () => {
  it("nhân viên nhập hàng: cộng stock, ghi đúng người làm từ phiên và giữ invariant", async () => {
    const productId = await createProductFixture("nhap");
    const variantId = await createVariantFixture({
      label: "nhap",
      productId,
      stock: 5,
    });
    activeServerClient = staff.client;
    revalidatePathMock.mockClear();

    const forgedActor = "99999999-9999-4999-8999-999999999999";
    const state = await restockAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({
        variantId,
        quantity: "7",
        note: "  Nhập lô mới  ",
        actorId: forgedActor,
        createdBy: forgedActor,
        created_by: forgedActor,
      }),
    );

    expect(state.status).toBe("success");
    expect(state.message).toContain("12");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/kho");

    expect(await readVariant(variantId)).toEqual({ stock: 12, reserved: 0 });
    const latest = (await readMoves(variantId))[0];
    expect(latest).toMatchObject({
      quantity: 7,
      reason: "nhap_hang",
      note: "Nhập lô mới",
      created_by: staff.userId,
      order_id: null,
    });
    expect(latest.id).toBeGreaterThan(0);
    await expectInvariant(variantId);

    const withoutNote = await restockAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, quantity: "1", note: "   " }),
    );
    expect(withoutNote.status).toBe("success");
    expect((await readMoves(variantId))[0].note).toBeNull();
    expect(await readVariant(variantId)).toEqual({ stock: 13, reserved: 0 });
    await expectInvariant(variantId);
  });

  it("nhập hàng từ chối số lượng sai, ghi chú quá dài và biến thể không tồn tại", async () => {
    const productId = await createProductFixture("nhap-sai");
    const variantId = await createVariantFixture({
      label: "nhap-sai",
      productId,
      stock: 2,
    });
    activeServerClient = staff.client;

    const zero = await restockAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, quantity: "0", note: "" }),
    );
    expect(zero.status).toBe("error");
    expect(zero.fieldErrors?.quantity).toContain("từ 1");
    expect(await readVariant(variantId)).toEqual({ stock: 2, reserved: 0 });

    const longNote = await restockAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, quantity: "3", note: "a".repeat(501) }),
    );
    expect(longNote.status).toBe("error");
    expect(longNote.fieldErrors?.note).toContain("500");
    expect(longNote.values?.quantity).toBe("3");

    const missing = await restockAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId: randomUUID(), quantity: "3", note: "" }),
    );
    expect(missing.status).toBe("error");
    expect(missing.message).toContain("Không tìm thấy biến thể");

    expect(await readMoves(variantId)).toHaveLength(1);
    await expectInvariant(variantId);
  });

  it("kiểm kho tính stock mới = số đếm - reserved, từ chối số đếm nhỏ hơn reserved", async () => {
    const productId = await createProductFixture("kiem");
    const variantId = await createVariantFixture({
      label: "kiem",
      productId,
      stock: 10,
    });
    await reserveStock(variantId, 2);
    expect(await readVariant(variantId)).toEqual({ stock: 8, reserved: 2 });
    await expectInvariant(variantId);

    activeServerClient = owner.client;
    revalidatePathMock.mockClear();

    const tooSmall = await stocktakeAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, counted: "1", note: "Kiểm cuối ngày" }),
    );
    expect(tooSmall.status).toBe("error");
    expect(tooSmall.message).toContain("Số đếm trên kệ (1)");
    expect(tooSmall.message).toContain("đang giữ cho đơn (2)");
    expect(tooSmall.message).toContain("nhỏ hơn số đang giữ");
    expect(await readVariant(variantId)).toEqual({ stock: 8, reserved: 2 });
    expect(await readMoves(variantId)).toHaveLength(2);
    await expectInvariant(variantId);

    const state = await stocktakeAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({
        variantId,
        counted: "7",
        note: "  Kiểm cuối ngày  ",
        actorId: "99999999-9999-4999-8999-999999999999",
      }),
    );
    expect(state.status).toBe("success");
    expect(state.message).toContain("8 → 5");
    expect(state.message).toContain("(-3)");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/kho");

    expect(await readVariant(variantId)).toEqual({ stock: 5, reserved: 2 });
    const afterChange = await readMoves(variantId);
    expect(afterChange).toHaveLength(3);
    expect(afterChange[0]).toMatchObject({
      quantity: -3,
      reason: "kiem_kho",
      note: "Kiểm cuối ngày",
      created_by: owner.userId,
    });
    await expectInvariant(variantId);

    // Đếm đúng số hàng trên kệ (5 còn bán + 2 đang giữ = 7) thì không ghi thêm biến động.
    const same = await stocktakeAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, counted: "7", note: "Kiểm lại" }),
    );
    expect(same.status).toBe("success");
    expect(same.message).toContain("giữ nguyên: 5");
    expect(await readVariant(variantId)).toEqual({ stock: 5, reserved: 2 });
    expect(await readMoves(variantId)).toHaveLength(3);
    expect((await readMoves(variantId))[0].id).toBe(afterChange[0].id);
    await expectInvariant(variantId);

    // Tìm thấy thêm hàng trên kệ thì tăng stock, vẫn giữ nguyên reserved.
    const more = await stocktakeAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, counted: "12", note: "Tìm thấy thêm hàng" }),
    );
    expect(more.status).toBe("success");
    expect(more.message).toContain("5 → 10");
    expect(more.message).toContain("(+5)");
    expect(await readVariant(variantId)).toEqual({ stock: 10, reserved: 2 });
    const afterMore = await readMoves(variantId);
    expect(afterMore).toHaveLength(4);
    expect(afterMore[0]).toMatchObject({
      quantity: 5,
      reason: "kiem_kho",
      note: "Tìm thấy thêm hàng",
      created_by: owner.userId,
    });
    await expectInvariant(variantId);
  });

  it("kiểm kho từ chối số đếm âm, lý do trống hoặc quá dài", async () => {
    const productId = await createProductFixture("kiem-sai");
    const variantId = await createVariantFixture({
      label: "kiem-sai",
      productId,
      stock: 4,
    });
    activeServerClient = staff.client;

    const negative = await stocktakeAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, counted: "-1", note: "Kiểm" }),
    );
    expect(negative.status).toBe("error");
    expect(negative.fieldErrors?.counted).toContain("không âm");

    const emptyNote = await stocktakeAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, counted: "4", note: "   " }),
    );
    expect(emptyNote.status).toBe("error");
    expect(emptyNote.fieldErrors?.note).toContain("lý do");

    const longNote = await stocktakeAction(
      INITIAL_STOCK_FORM_STATE,
      formDataOf({ variantId, counted: "4", note: "a".repeat(501) }),
    );
    expect(longNote.status).toBe("error");
    expect(longNote.fieldErrors?.note).toContain("500");

    expect(await readVariant(variantId)).toEqual({ stock: 4, reserved: 0 });
    expect(await readMoves(variantId)).toHaveLength(1);
    await expectInvariant(variantId);
  });

  it("vừa nhập hàng vừa có đơn cùng lúc vẫn giữ tổng stock_moves = stock", async () => {
    const productId = await createProductFixture("song-song");
    const variantId = await createVariantFixture({
      label: "song-song",
      productId,
      stock: 5,
    });

    const operations: Array<Promise<unknown>> = [];
    for (let index = 0; index < 5; index += 1) {
      operations.push(
        (async () => {
          const { data, error } = await serviceClient!.rpc(
            "restock_variant",
            {
              p_variant_id: variantId,
              p_quantity: 4,
              p_actor_id: staff.userId,
              p_note: `Nhập song song ${index}`,
            },
          );
          expect(error).toBeNull();
          return data;
        })(),
      );
      operations.push(
        (async () => {
          // Mỗi đơn giữ 1 món cùng lúc với nhập hàng.
          const { data, error } = await serviceClient!.rpc("create_order", {
            p_idempotency_key: `kho-song-song-${randomUUID()}`,
            p_payment_method: "cod",
            p_items: [{ variantId, quantity: 1 }],
          });
          expect(error).toBeNull();
          const result = data as { id: string };
          orderIds.add(result.id);
          return result;
        })(),
      );
    }

    await Promise.all(operations);

    expect(await readVariant(variantId)).toEqual({ stock: 20, reserved: 5 });
    const moves = await readMoves(variantId);
    expect(moves).toHaveLength(11);
    expect(moves.some((move) => move.quantity === 0)).toBe(false);
    expect(await sumMoves(variantId)).toBe(20);
    await expectInvariant(variantId);
  });
});

describe("trang kho: tìm kiếm, cảnh báo sắp hết, phân trang và lịch sử (database local)", () => {
  it("tìm biến thể, phân trang server và cảnh báo sắp hết", async () => {
    const prefix = `T44P${suffix}`;
    const productId = await createProductFixture("tim-kiem");
    for (let index = 1; index <= 12; index += 1) {
      const number = String(index).padStart(2, "0");
      await createVariantFixture({
        label: `tim-${number}`,
        productId,
        stock: 20 + index,
        name: `Biến thể ${prefix}-${number}`,
        sku: `SKU-${prefix}-${number}`,
      });
    }

    const lowProductId = await createProductFixture("sap-het");
    const lowStockIds: string[] = [];
    for (const [label, stock] of [
      ["het", 0],
      ["sap-1", 1],
      ["sap-5", LOW_STOCK_THRESHOLD],
    ] as const) {
      lowStockIds.push(
        await createVariantFixture({
          label: `low-${label}`,
          productId: lowProductId,
          stock,
          name: `Biến thể ${label} ${suffix}`,
        }),
      );
    }

    const page1 = await loadWarehouse(
      staff.client,
      () => serviceClient!,
      parseWarehouseFilters({ q: prefix, trang: "1" }),
    );
    expect(page1.ok).toBe(true);
    if (page1.ok) {
      expect(page1.total).toBe(12);
      expect(page1.totalPages).toBe(2);
      expect(page1.variants).toHaveLength(10);
      expect(page1.variants[0].name).toContain(`${prefix}-01`);
      expect(page1.variants[9].name).toContain(`${prefix}-10`);
      expect(page1.lowStockTotal).toBeGreaterThanOrEqual(3);
      expect(
        page1.lowStock.every((variant) => variant.stock <= LOW_STOCK_THRESHOLD),
      ).toBe(true);
      expect(page1.lowStock.some((variant) => variant.id === lowStockIds[0])).toBe(
        true,
      );
    }

    const page2 = await loadWarehouse(
      staff.client,
      () => serviceClient!,
      parseWarehouseFilters({ q: prefix, trang: "2" }),
    );
    expect(page2.ok).toBe(true);
    if (page2.ok) {
      expect(page2.total).toBe(12);
      expect(page2.variants).toHaveLength(2);
      expect(page2.variants[0].name).toContain(`${prefix}-11`);
      expect(page2.variants[1].name).toContain(`${prefix}-12`);
    }

    // Gõ tên sản phẩm vẫn ra đủ biến thể của sản phẩm đó.
    const byProduct = await loadWarehouse(
      staff.client,
      () => serviceClient!,
      parseWarehouseFilters({ q: `Sản phẩm sap-het ${suffix}` }),
    );
    expect(byProduct).toMatchObject({ ok: true, total: 3 });

    const beyond = await loadWarehouse(
      staff.client,
      () => serviceClient!,
      parseWarehouseFilters({ q: prefix, trang: "99" }),
    );
    expect(beyond).toMatchObject({ ok: false, outOfRange: true });

    activeServerClient = owner.client;
    const element = await AdminKhoPage({
      searchParams: Promise.resolve({ q: prefix, trang: "2" }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Kho và lịch sử tồn");
    expect(html).toContain("Chủ tiệm");
    expect(html).toContain("Cảnh báo sắp hết");
    expect(html).toContain("Trang 2 / 2");
    expect(html).toContain(`${prefix}-11`);
    expect(html).toContain(`${prefix}-12`);
    expect(html).not.toContain(`${prefix}-01`);
  });

  it("lịch sử tồn phân trang ở server, ghi lý do và người làm", async () => {
    const productId = await createProductFixture("lich-su");
    const variantId = await createVariantFixture({
      label: "lich-su",
      productId,
      stock: 5,
    });

    for (let index = 1; index <= 11; index += 1) {
      const { error } = await serviceClient!.rpc("restock_variant", {
        p_variant_id: variantId,
        p_quantity: 1,
        p_actor_id: staff.userId,
        p_note: `Nhập lần ${index}`,
      });
      expect(error).toBeNull();
    }

    const first = await loadWarehouse(
      staff.client,
      () => serviceClient!,
      parseWarehouseFilters({ "bien-the": variantId }),
    );
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.selectedVariant?.id).toBe(variantId);
      expect(first.selectedVariant?.stock).toBe(16);
      expect(first.historyTotal).toBe(12);
      expect(first.historyTotalPages).toBe(2);
      expect(first.history).toHaveLength(10);
      expect(first.history[0]).toMatchObject({
        quantity: 1,
        reason: "nhap_hang",
        note: "Nhập lần 11",
        actorName: "Nguyễn Nhân Viên",
      });
      expect(first.history[9].note).toBe("Nhập lần 2");
    }

    const second = await loadWarehouse(
      staff.client,
      () => serviceClient!,
      parseWarehouseFilters({
        "bien-the": variantId,
        "trang-lich-su": "2",
      }),
    );
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.historyTotal).toBe(12);
      expect(second.historyTotalPages).toBe(2);
      expect(second.history).toHaveLength(2);
      expect(second.history.map((move) => move.note)).toEqual([
        "Nhập lần 1",
        "Ghi nhận tồn ban đầu",
      ]);
      expect(second.history[1].actorName).toBe("Hệ thống");
      expect(second.history[1].reason).toBe("kiem_kho");
    }

    activeServerClient = staff.client;
    const element = await AdminKhoPage({
      searchParams: Promise.resolve({
        "bien-the": variantId,
        "trang-lich-su": "2",
      }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Lịch sử tồn");
    expect(html).toContain("Trang 2 / 2");
    expect(html).toContain("Nhập lần 1");
    expect(html).toContain("Ghi nhận tồn ban đầu");
    expect(html).toContain("Người làm: Nguyễn Nhân Viên");
    expect(html).toContain("Người làm: Hệ thống");
    expect(html).not.toContain("Nhập lần 11");
    expect(html).toContain("Số đếm thực tế trên kệ");
  });

  it("báo lỗi rõ khi biến thể đã chọn không tồn tại", async () => {
    activeServerClient = staff.client;
    const element = await AdminKhoPage({
      searchParams: Promise.resolve({ "bien-the": randomUUID() }),
    });
    const html = renderToStaticMarkup(element);
    expect(html).toContain("Không tìm thấy biến thể đã chọn");
  });
});
