import {
  execFileSync,
  execSync,
  spawn,
  type ChildProcess,
} from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { changeOrderStatusAction } from "@/app/admin/don-hang/actions";
import AdminOrderDetailPage from "@/app/admin/don-hang/[id]/page";
import AdminOrdersPage from "@/app/admin/don-hang/page";
import { AdminAccessError, formatVietnamDateTime } from "@/lib/admin";
import { getAdminOrderDetail, listAdminOrders } from "@/lib/admin-orders";
import type { Database } from "@/lib/database.types";
import { createPublicClient } from "@/lib/db";
import { formatVnd } from "@/lib/money";
import {
  INITIAL_ORDER_ACTION_STATE,
  ORDER_NOTE_MAX_LENGTH,
  ORDER_NOTE_TOO_LONG_MESSAGE,
  ORDER_NOT_FOUND_MESSAGE,
  STALE_ORDER_MESSAGE,
} from "@/lib/order-status";
import { ACTOR_MISSING_LABEL } from "@/lib/stock";

type OrderStatus = Database["public"]["Enums"]["order_status"];
type PaymentMethod = Database["public"]["Enums"]["payment_method"];
type OrderUpdate = Database["public"]["Tables"]["orders"]["Update"];
type TestUser = {
  userId: string;
  email: string;
  client: SupabaseClient<Database>;
};
type ChangeResult = {
  order_id: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  note: string | null;
  created_at: string;
};

let activeServerClient: SupabaseClient<Database> | null = null;
let serviceClient: SupabaseClient<Database>;
let anon: SupabaseClient<Database>;
let staff: TestUser;
let owner: TestUser;
let customer: TestUser;

const redirectMock = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);
const notFoundMock = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
);
const revalidatePathMock = vi.hoisted(() => vi.fn());
const serviceFactoryCalls = vi.hoisted(() => ({ count: 0 }));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  notFound: notFoundMock,
  usePathname: () => "/admin/don-hang",
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => {
    if (!activeServerClient) {
      throw new Error("Thiếu phiên server trong test");
    }
    return activeServerClient;
  },
  createServiceSupabaseClient: () => {
    serviceFactoryCalls.count += 1;
    return serviceClient;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  activeServerClient = null;
  serviceFactoryCalls.count = 0;
});

const TEST_PASSWORD = "matkhau123";
const EXPECTED_CRON_JOB =
  "expire-orders|* * * * *|select public.expire_orders()|true";
const RESCHEDULE_CRON_SQL = `do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid
    from cron.job
    where jobname = 'expire-orders'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'expire-orders',
    '* * * * *',
    'select public.expire_orders()'
  );
end;
$$;`;

let apiUrl = "";
let anonKey = "";
let suffix = "";
let categoryId = "";
let dbContainer = "";
let initialCronJob = "";
let variantSeq = 0;
const productIds: string[] = [];
const variantIds: string[] = [];
const orderIds = new Set<string>();
const createdUserIds: string[] = [];
const activeLocks = new Set<ChildProcess>();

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

  const apiUrlValue = get("API_URL");
  const anonKeyValue = get("ANON_KEY");
  const serviceRoleKey = get("SERVICE_ROLE_KEY");

  if (!apiUrlValue || !anonKeyValue || !serviceRoleKey) {
    throw new Error(
      "Thiếu API_URL, ANON_KEY hoặc SERVICE_ROLE_KEY của Supabase local",
    );
  }

  return {
    apiUrl: apiUrlValue,
    anonKey: anonKeyValue,
    serviceRoleKey,
  };
}

function findDbContainer(): string {
  const names = execFileSync(
    "docker",
    ["ps", "--filter", "name=supabase_db_", "--format", "{{.Names}}"],
    { encoding: "utf8" },
  )
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (names.length === 0) {
    throw new Error("Không tìm thấy container database Supabase local");
  }

  return names[0];
}

function runSql(sql: string): string {
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "-e",
      "PGCLIENTENCODING=UTF8",
      dbContainer,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-X",
      "-q",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input: sql, encoding: "utf8" },
  ).trim();
}

function readCronJob(): string {
  return runSql(
    "select jobname || '|' || schedule || '|' || command || '|' || active::text from cron.job where jobname = 'expire-orders' order by jobid;",
  );
}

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
  const email = `t43-${role}-${randomUUID().slice(0, 8)}@vidu.test`;
  const { data: created, error } = await serviceClient.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : undefined,
  });
  expect(error).toBeNull();
  const userId = created.user!.id;
  createdUserIds.push(userId);

  const { error: profileError } = await serviceClient
    .from("profiles")
    .update({ role })
    .eq("id", userId);
  expect(profileError).toBeNull();

  const client = createAuthClient();
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password: TEST_PASSWORD,
  });
  expect(signInError).toBeNull();

  return { userId, email, client };
}

async function createVariant(label: string, stock: number): Promise<string> {
  variantSeq += 1;
  const uniqueLabel = `${label}-${variantSeq}`;

  const { data: product, error: productError } = await serviceClient
    .from("products")
    .insert({
      category_id: categoryId,
      name: `Sản phẩm T43 ${uniqueLabel}`,
      slug: `t43-${uniqueLabel}-${suffix}`.toLowerCase(),
      price: 1_000_000,
      status: "published",
    })
    .select("id")
    .single();
  expect(productError).toBeNull();
  productIds.push(product!.id);

  const { data: variant, error: variantError } = await serviceClient
    .from("variants")
    .insert({
      product_id: product!.id,
      name: `Biến thể ${label}`,
      sku: `T43-${uniqueLabel}-${suffix}`,
      price: 1_000_000,
      stock,
      reserved: 0,
    })
    .select("id")
    .single();
  expect(variantError).toBeNull();
  variantIds.push(variant!.id);

  const { error: moveError } = await serviceClient.from("stock_moves").insert({
    variant_id: variant!.id,
    quantity: stock,
    reason: "kiem_kho",
    note: "Ghi nhận tồn ban đầu",
  });
  expect(moveError).toBeNull();

  return variant!.id;
}

async function createOrder(
  paymentMethod: PaymentMethod,
  items: { variantId: string; quantity: number }[],
  overrides: OrderUpdate = {},
): Promise<string> {
  const { data, error } = await serviceClient.rpc("create_order", {
    p_idempotency_key: `t43-${randomUUID()}`,
    p_payment_method: paymentMethod,
    p_items: items,
  });
  expect(error).toBeNull();
  const order = data as unknown as { id: string; total: number };
  orderIds.add(order.id);

  const shippingFee = overrides.shipping_fee ?? 0;
  const patch: OrderUpdate = {
    recipient_name: "Khách T43",
    recipient_phone: `0987${Math.floor(100000 + Math.random() * 900000)}`,
    delivery: "hcm",
    address: "123 Nguyễn Trãi, Quận 1",
    note: null,
    shipping_fee: shippingFee,
    total: order.total + shippingFee,
    ...overrides,
  };

  const { error: updateError } = await serviceClient
    .from("orders")
    .update(patch)
    .eq("id", order.id);
  expect(updateError).toBeNull();

  return order.id;
}

async function updateOrder(orderId: string, patch: OrderUpdate) {
  const { error } = await serviceClient
    .from("orders")
    .update(patch)
    .eq("id", orderId);
  expect(error).toBeNull();
}

async function setExpired(orderId: string) {
  await updateOrder(orderId, {
    expires_at: new Date(Date.now() - 60_000).toISOString(),
  });
}

async function changeOrder(
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  note: string | null,
  staffId: string | null = staff.userId,
  client: SupabaseClient<Database> = serviceClient,
) {
  return client.rpc("change_order_status", {
    p_order_id: orderId,
    p_from: from,
    p_to: to,
    p_note: note as unknown as string,
    p_staff: staffId as unknown as string,
  });
}

async function changeOk(
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  note: string | null,
  staffId: string = staff.userId,
): Promise<ChangeResult> {
  const { data, error } = await changeOrder(orderId, from, to, note, staffId);
  expect(error).toBeNull();
  return data as unknown as ChangeResult;
}

async function readOrder(orderId: string) {
  const { data, error } = await serviceClient
    .from("orders")
    .select(
      "id, code, status, payment_method, expires_at, created_at, recipient_name, recipient_phone, delivery, address, note, shipping_fee, total",
    )
    .eq("id", orderId)
    .single();
  expect(error).toBeNull();
  return data!;
}

async function readVariant(variantId: string) {
  const { data, error } = await serviceClient
    .from("variants")
    .select("stock, reserved")
    .eq("id", variantId)
    .single();
  expect(error).toBeNull();
  return data!;
}

async function readMovesForOrder(orderId: string) {
  const { data, error } = await serviceClient
    .from("stock_moves")
    .select(
      "id, variant_id, order_id, quantity, reason, note, created_by, created_at",
    )
    .eq("order_id", orderId)
    .order("id", { ascending: true });
  expect(error).toBeNull();
  return data ?? [];
}

async function readEvents(orderId: string) {
  const { data, error } = await serviceClient
    .from("order_events")
    .select(
      "id, order_id, from_status, to_status, note, created_by, created_at",
    )
    .eq("order_id", orderId)
    .order("id", { ascending: true });
  expect(error).toBeNull();
  return data ?? [];
}

async function expectStock(
  variantId: string,
  expected: { stock: number; reserved: number },
) {
  expect(await readVariant(variantId)).toEqual(expected);

  const { data, error } = await serviceClient
    .from("stock_moves")
    .select("quantity")
    .eq("variant_id", variantId);
  expect(error).toBeNull();
  const total = (data ?? []).reduce((sum, move) => sum + move.quantity, 0);
  expect(total).toBe(expected.stock);
}

async function expireOrders(limit = 1000) {
  const { data, error } = await serviceClient.rpc("expire_orders", {
    p_limit: limit,
  });
  expect(error).toBeNull();
  return data as unknown as { expired: number; order_ids: string[] };
}

function statusForm(entries: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    form.set(key, value);
  }
  return form;
}

function plainHtml(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

async function holdOrderLock(
  orderId: string,
): Promise<{ release: () => Promise<void> }> {
  const child = spawn(
    "docker",
    [
      "exec",
      "-i",
      dbContainer,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-X",
      "-q",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { stdio: ["pipe", "pipe", "pipe"] },
  );
  activeLocks.add(child);

  let output = "";
  let errorOutput = "";
  child.stderr!.on("data", (chunk: Buffer) => {
    errorOutput += chunk.toString();
  });

  const locked = new Promise<void>((resolve, reject) => {
    child.stdout!.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes("LOCKED")) resolve();
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (!output.includes("LOCKED")) {
        reject(new Error(`psql thoát sớm (${code}): ${errorOutput}`));
      }
    });
  });

  child.stdin!.write(
    `begin;\nselect id from public.orders where id = '${orderId}' for update;\n\\echo LOCKED\n`,
  );
  await locked;

  return {
    async release() {
      if (child.exitCode !== null) return;
      const exited = new Promise<void>((resolve) => {
        child.once("exit", () => resolve());
      });
      child.stdin!.write("commit;\n\\q\n");
      child.stdin!.end();
      await exited;
      activeLocks.delete(child);
    },
  };
}

async function withTimeout<T>(
  promise: PromiseLike<T>,
  ms: number,
  message: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  process.env.NEXT_PUBLIC_SUPABASE_URL = apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = env.serviceRoleKey;

  serviceClient = createClient<Database>(apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  anon = createPublicClient();
  suffix = randomUUID().slice(0, 8).toUpperCase();
  dbContainer = findDbContainer();

  initialCronJob = readCronJob();
  expect(initialCronJob).toBe(EXPECTED_CRON_JOB);
  runSql(
    "select cron.unschedule(jobid) from cron.job where jobname = 'expire-orders';",
  );

  const { data: category, error: categoryError } = await serviceClient
    .from("categories")
    .insert({ name: `Danh mục T43 ${suffix}`, slug: `danh-muc-t43-${suffix.toLowerCase()}` })
    .select("id")
    .single();
  expect(categoryError).toBeNull();
  categoryId = category!.id;

  staff = await createUserWithRole("nhan_vien", "Nhân viên T43");
  owner = await createUserWithRole("chu_tiem", "Chủ tiệm T43");
  customer = await createUserWithRole("khach", "Khách T43");
});

afterAll(async () => {
  for (const child of activeLocks) {
    child.kill();
  }
  activeLocks.clear();

  if (!serviceClient) return;

  const ids = [...orderIds];
  if (ids.length > 0) {
    await serviceClient.from("order_events").delete().in("order_id", ids);
    await serviceClient.from("stock_moves").delete().in("order_id", ids);
    await serviceClient.from("order_items").delete().in("order_id", ids);
    await serviceClient.from("orders").delete().in("id", ids);
  }

  const variantIdsToDelete = variantIds.filter(Boolean);
  if (variantIdsToDelete.length > 0) {
    await serviceClient
      .from("stock_moves")
      .delete()
      .in("variant_id", variantIdsToDelete);
    await serviceClient
      .from("order_items")
      .delete()
      .in("variant_id", variantIdsToDelete);
    await serviceClient.from("variants").delete().in("id", variantIdsToDelete);
  }

  const productIdsToDelete = productIds.filter(Boolean);
  if (productIdsToDelete.length > 0) {
    await serviceClient.from("products").delete().in("id", productIdsToDelete);
  }

  if (categoryId) {
    await serviceClient.from("categories").delete().eq("id", categoryId);
  }

  for (const id of createdUserIds) {
    try {
      await serviceClient.auth.admin.deleteUser(id);
    } catch {
      // Tài khoản tạm có thể đã bị xóa trong test.
    }
  }

  if (dbContainer) {
    runSql(RESCHEDULE_CRON_SQL);
  }
});

describe("change_order_status: luồng trạng thái và tổng kho", () => {
  it("giao hàng đi đủ bước với hcm, tinh_khac, delivery null; hàng rời tiệm chỉ giảm reserved", async () => {
    for (const delivery of ["hcm", "tinh_khac", null] as const) {
      const variant = await createVariant(`luong-${delivery ?? "null"}`, 10);
      const orderId = await createOrder(
        "cod",
        [{ variantId: variant, quantity: 2 }],
        { delivery },
      );

      expect(await readOrder(orderId)).toMatchObject({
        status: "da_xac_nhan",
        delivery,
      });
      await expectStock(variant, { stock: 8, reserved: 2 });

      const packed = await changeOk(
        orderId,
        "da_xac_nhan",
        "dang_dong_goi",
        null,
      );
      expect(packed).toMatchObject({
        order_id: orderId,
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        note: null,
      });
      expect(Number.isNaN(new Date(packed.created_at).getTime())).toBe(false);
      await expectStock(variant, { stock: 8, reserved: 2 });
      expect(await readMovesForOrder(orderId)).toHaveLength(1);

      const shipping = await changeOk(
        orderId,
        "dang_dong_goi",
        "dang_giao",
        "  Giao ca chiều  ",
      );
      expect(shipping.note).toBe("Giao ca chiều");
      expect(await readOrder(orderId)).toMatchObject({ status: "dang_giao" });
      await expectStock(variant, { stock: 8, reserved: 0 });
      expect(await readMovesForOrder(orderId)).toHaveLength(1);

      const done = await changeOk(
        orderId,
        "dang_giao",
        "hoan_tat",
        "Khách đã nhận hàng",
      );
      expect(done).toMatchObject({
        from_status: "dang_giao",
        to_status: "hoan_tat",
        note: "Khách đã nhận hàng",
      });
      expect(await readOrder(orderId)).toMatchObject({ status: "hoan_tat" });
      await expectStock(variant, { stock: 8, reserved: 0 });
      expect(await readMovesForOrder(orderId)).toHaveLength(1);

      const events = await readEvents(orderId);
      expect(events).toHaveLength(3);
      expect(events[0]).toMatchObject({
        order_id: orderId,
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        note: null,
        created_by: staff.userId,
      });
      expect(events[2]).toMatchObject({
        from_status: "dang_giao",
        to_status: "hoan_tat",
        note: "Khách đã nhận hàng",
        created_by: staff.userId,
      });

      for (const [to, note] of [
        ["doi_tra", null],
        ["da_huy", "Không cho hủy sau hoàn tất"],
      ] as const) {
        const rejected = await changeOrder(orderId, "hoan_tat", to, note);
        expect(rejected.error?.message).toContain(
          `Không thể chuyển đơn từ hoan_tat sang ${to}`,
        );
        expect(rejected.data).toBeNull();
      }

      expect(await readOrder(orderId)).toMatchObject({ status: "hoan_tat" });
      await expectStock(variant, { stock: 8, reserved: 0 });
      expect(await readEvents(orderId)).toHaveLength(3);
    }
  });

  it("nhận tại tiệm: đóng gói xong hoàn tất tại tiệm, không cho đi giao", async () => {
    const variant = await createVariant("tai-tiem", 10);
    const orderId = await createOrder(
      "cod",
      [{ variantId: variant, quantity: 2 }],
      { delivery: "tai_tiem" },
    );
    await changeOk(orderId, "da_xac_nhan", "dang_dong_goi", null);
    await expectStock(variant, { stock: 8, reserved: 2 });

    const shipRejected = await changeOrder(
      orderId,
      "dang_dong_goi",
      "dang_giao",
      null,
    );
    expect(shipRejected.error?.message).toContain(
      "Không thể chuyển đơn từ dang_dong_goi sang dang_giao",
    );
    expect(await readOrder(orderId)).toMatchObject({
      status: "dang_dong_goi",
    });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(await readMovesForOrder(orderId)).toHaveLength(1);

    await changeOk(
      orderId,
      "dang_dong_goi",
      "hoan_tat",
      "Khách nhận tại tiệm",
    );
    expect(await readOrder(orderId)).toMatchObject({ status: "hoan_tat" });
    await expectStock(variant, { stock: 8, reserved: 0 });
    expect(await readMovesForOrder(orderId)).toHaveLength(1);
    const events = await readEvents(orderId);
    expect(events.at(-1)).toMatchObject({
      from_status: "dang_dong_goi",
      to_status: "hoan_tat",
      note: "Khách nhận tại tiệm",
    });
  });

  it("chặn các cặp sai, kể cả tự xác nhận thanh toán và đổi trả", async () => {
    const variant = await createVariant("cap-sai", 10);

    // Chờ thanh toán chỉ được hủy, không được tự xác nhận đã nhận tiền.
    const waiting = await createOrder(
      "chuyen_khoan",
      [{ variantId: variant, quantity: 1 }],
    );
    const selfConfirm = await changeOrder(
      waiting,
      "cho_thanh_toan",
      "da_xac_nhan",
      "Tự xác nhận",
    );
    expect(selfConfirm.error?.message).toContain(
      "Không thể chuyển đơn từ cho_thanh_toan sang da_xac_nhan",
    );
    expect(await readOrder(waiting)).toMatchObject({
      status: "cho_thanh_toan",
    });
    await expectStock(variant, { stock: 9, reserved: 1 });
    expect(await readEvents(waiting)).toHaveLength(0);

    // Đơn đã xác nhận không được nhảy thẳng sang giao hoặc hoàn tất.
    const confirmed = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    for (const to of ["dang_giao", "hoan_tat"] as const) {
      const skipped = await changeOrder(confirmed, "da_xac_nhan", to, null);
      expect(skipped.error?.message).toContain(
        `Không thể chuyển đơn từ da_xac_nhan sang ${to}`,
      );
    }
    expect(await readOrder(confirmed)).toMatchObject({
      status: "da_xac_nhan",
    });

    // Đơn giao ngoài không được hoàn tất khi còn ở bước đóng gói.
    const shipping = await createOrder(
      "cod",
      [{ variantId: variant, quantity: 1 }],
    );
    await changeOk(shipping, "da_xac_nhan", "dang_dong_goi", null);
    const wrongEnd = await changeOrder(
      shipping,
      "dang_dong_goi",
      "hoan_tat",
      null,
    );
    expect(wrongEnd.error?.message).toContain(
      "Không thể chuyển đơn từ dang_dong_goi sang hoan_tat",
    );
    expect(await readOrder(shipping)).toMatchObject({
      status: "dang_dong_goi",
    });

    // Hết hạn không được mở lại; đã hủy không được xác nhận lại.
    const expired = await createOrder(
      "chuyen_khoan",
      [{ variantId: variant, quantity: 1 }],
    );
    await setExpired(expired);
    const expiredResult = await expireOrders(1000);
    expect(expiredResult.order_ids).toContain(expired);
    const reopenExpired = await changeOrder(
      expired,
      "het_han",
      "da_xac_nhan",
      "Mở lại",
    );
    expect(reopenExpired.error?.message).toContain(
      "Không thể chuyển đơn từ het_han sang da_xac_nhan",
    );
    expect(await readOrder(expired)).toMatchObject({ status: "het_han" });

    const cancelled = await createOrder(
      "cod",
      [{ variantId: variant, quantity: 1 }],
    );
    await changeOk(cancelled, "da_xac_nhan", "da_huy", "Hủy thử");
    const reopenCancelled = await changeOrder(
      cancelled,
      "da_huy",
      "da_xac_nhan",
      "Mở lại",
    );
    expect(reopenCancelled.error?.message).toContain(
      "Không thể chuyển đơn từ da_huy sang da_xac_nhan",
    );
    expect(await readOrder(cancelled)).toMatchObject({ status: "da_huy" });
  });

  it("hủy từ từng trạng thái trả đúng tồn, ghi huy_don và lịch sử", async () => {
    const cases = [
      {
        name: "cho_thanh_toan",
        from: "cho_thanh_toan",
        payment: "chuyen_khoan",
        returns: true,
      },
      {
        name: "da_xac_nhan",
        from: "da_xac_nhan",
        payment: "cod",
        returns: true,
      },
      {
        name: "dang_dong_goi",
        from: "dang_dong_goi",
        payment: "cod",
        returns: true,
      },
      {
        name: "dang_giao",
        from: "dang_giao",
        payment: "cod",
        returns: true,
      },
      {
        name: "can_xu_ly_giu",
        from: "can_xu_ly",
        payment: "cod",
        returns: true,
      },
      {
        name: "can_xu_ly_da_tra",
        from: "can_xu_ly",
        payment: "chuyen_khoan",
        returns: false,
      },
    ] as const;

    for (const testCase of cases) {
      const variantA = await createVariant(`huy-${testCase.name}-a`, 10);
      const variantB = await createVariant(`huy-${testCase.name}-b`, 5);
      const orderId = await createOrder(
        testCase.payment,
        [
          { variantId: variantA, quantity: 2 },
          { variantId: variantB, quantity: 1 },
        ],
        { delivery: "hcm" },
      );

      if (testCase.name === "dang_dong_goi") {
        await changeOk(orderId, "da_xac_nhan", "dang_dong_goi", null);
      } else if (testCase.name === "dang_giao") {
        await changeOk(orderId, "da_xac_nhan", "dang_dong_goi", null);
        await changeOk(orderId, "dang_dong_goi", "dang_giao", null);
      } else if (testCase.name === "can_xu_ly_giu") {
        await updateOrder(orderId, { status: "can_xu_ly" });
      } else if (testCase.name === "can_xu_ly_da_tra") {
        await setExpired(orderId);
        const expired = await expireOrders(1000);
        expect(expired.order_ids).toContain(orderId);
        await updateOrder(orderId, { status: "can_xu_ly" });
      }

      if (testCase.name === "can_xu_ly_da_tra") {
        await expectStock(variantA, { stock: 10, reserved: 0 });
        await expectStock(variantB, { stock: 5, reserved: 0 });
      } else if (testCase.name === "dang_giao") {
        await expectStock(variantA, { stock: 8, reserved: 0 });
        await expectStock(variantB, { stock: 4, reserved: 0 });
      } else {
        await expectStock(variantA, { stock: 8, reserved: 2 });
        await expectStock(variantB, { stock: 4, reserved: 1 });
      }

      const movesBefore = await readMovesForOrder(orderId);
      const eventsBefore = await readEvents(orderId);
      const note = `Hủy đơn ${testCase.name}`;
      const result = await changeOk(
        orderId,
        testCase.from,
        "da_huy",
        `  ${note}  `,
      );
      expect(result).toMatchObject({
        order_id: orderId,
        from_status: testCase.from,
        to_status: "da_huy",
        note,
      });

      expect(await readOrder(orderId)).toMatchObject({ status: "da_huy" });
      await expectStock(variantA, { stock: 10, reserved: 0 });
      await expectStock(variantB, { stock: 5, reserved: 0 });

      const movesAfter = await readMovesForOrder(orderId);
      const huyMoves = movesAfter.filter((move) => move.reason === "huy_don");
      if (testCase.returns) {
        expect(movesAfter).toHaveLength(movesBefore.length + 2);
        expect(huyMoves).toHaveLength(2);
        expect(huyMoves).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              variant_id: variantA,
              order_id: orderId,
              quantity: 2,
              reason: "huy_don",
              note,
              created_by: staff.userId,
            }),
            expect.objectContaining({
              variant_id: variantB,
              order_id: orderId,
              quantity: 1,
              reason: "huy_don",
              note,
              created_by: staff.userId,
            }),
          ]),
        );
      } else {
        expect(movesAfter).toHaveLength(movesBefore.length);
        expect(huyMoves).toHaveLength(0);
        expect(
          movesAfter.filter((move) => move.reason === "het_han"),
        ).toHaveLength(2);
      }

      const eventsAfter = await readEvents(orderId);
      expect(eventsAfter).toHaveLength(eventsBefore.length + 1);
      const lastEvent = eventsAfter.at(-1)!;
      expect(lastEvent).toMatchObject({
        order_id: orderId,
        from_status: testCase.from,
        to_status: "da_huy",
        note,
        created_by: staff.userId,
      });
      expect(new Date(lastEvent.created_at).getTime()).toBe(
        new Date(result.created_at).getTime(),
      );
    }
  });
});

describe("change_order_status: can_xu_ly, lý do và quyền", () => {
  it("can_xu_ly còn giữ hàng xác nhận lại không đổi tồn; đã trả hàng thì giữ lại và ghi dat_hang", async () => {
    const holdingVariant = await createVariant("cxl-giu-hang", 10);
    const holdingOrder = await createOrder("cod", [
      { variantId: holdingVariant, quantity: 2 },
    ]);
    await updateOrder(holdingOrder, { status: "can_xu_ly" });
    const holdingMovesBefore = await readMovesForOrder(holdingOrder);

    const holdingResult = await changeOk(
      holdingOrder,
      "can_xu_ly",
      "da_xac_nhan",
      "  Khách báo đã chuyển khoản  ",
    );
    expect(holdingResult).toMatchObject({
      from_status: "can_xu_ly",
      to_status: "da_xac_nhan",
      note: "Khách báo đã chuyển khoản",
    });
    expect(await readOrder(holdingOrder)).toMatchObject({
      status: "da_xac_nhan",
    });
    await expectStock(holdingVariant, { stock: 8, reserved: 2 });
    expect(await readMovesForOrder(holdingOrder)).toHaveLength(
      holdingMovesBefore.length,
    );
    expect(await readMovesForOrder(holdingOrder)).toEqual(
      expect.arrayContaining(
        holdingMovesBefore.map((move) =>
          expect.objectContaining({ id: move.id }),
        ),
      ),
    );
    expect(await readEvents(holdingOrder)).toEqual([
      expect.objectContaining({
        order_id: holdingOrder,
        from_status: "can_xu_ly",
        to_status: "da_xac_nhan",
        note: "Khách báo đã chuyển khoản",
        created_by: staff.userId,
      }),
    ]);

    const returnedVariant = await createVariant("cxl-da-tra", 10);
    const returnedOrder = await createOrder("chuyen_khoan", [
      { variantId: returnedVariant, quantity: 2 },
    ]);
    await setExpired(returnedOrder);
    const expired = await expireOrders(1000);
    expect(expired.order_ids).toContain(returnedOrder);
    await expectStock(returnedVariant, { stock: 10, reserved: 0 });
    await updateOrder(returnedOrder, { status: "can_xu_ly" });
    const returnedMovesBefore = await readMovesForOrder(returnedOrder);

    await changeOk(
      returnedOrder,
      "can_xu_ly",
      "da_xac_nhan",
      "Tiền về muộn, giữ hàng lại",
    );
    expect(await readOrder(returnedOrder)).toMatchObject({
      status: "da_xac_nhan",
    });
    await expectStock(returnedVariant, { stock: 8, reserved: 2 });
    const returnedMovesAfter = await readMovesForOrder(returnedOrder);
    expect(returnedMovesAfter).toHaveLength(returnedMovesBefore.length + 1);
    expect(returnedMovesAfter.at(-1)).toMatchObject({
      variant_id: returnedVariant,
      order_id: returnedOrder,
      quantity: -2,
      reason: "dat_hang",
      note: "Tiền về muộn, giữ hàng lại",
      created_by: staff.userId,
    });
    expect(await readEvents(returnedOrder)).toEqual([
      expect.objectContaining({
        from_status: "can_xu_ly",
        to_status: "da_xac_nhan",
        note: "Tiền về muộn, giữ hàng lại",
        created_by: staff.userId,
      }),
    ]);
  });

  it("can_xu_ly đã trả hàng mà thiếu tồn thì từ chối và hoàn lại toàn bộ thay đổi", async () => {
    const created = [
      await createVariant("cxl-thieu-a", 5),
      await createVariant("cxl-thieu-b", 5),
    ];
    const [firstVariant, secondVariant] = created.sort();
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: firstVariant, quantity: 2 },
      { variantId: secondVariant, quantity: 2 },
    ]);
    await setExpired(orderId);
    const expired = await expireOrders(1000);
    expect(expired.order_ids).toContain(orderId);
    await expectStock(firstVariant, { stock: 5, reserved: 0 });
    await expectStock(secondVariant, { stock: 5, reserved: 0 });
    await updateOrder(orderId, { status: "can_xu_ly" });

    // Biến thể thứ hai (id lớn hơn) không còn đủ tồn để giữ lại 2 món.
    const empty = await serviceClient
      .from("variants")
      .update({ stock: 0 })
      .eq("id", secondVariant);
    expect(empty.error).toBeNull();
    const adjust = await serviceClient.from("stock_moves").insert({
      variant_id: secondVariant,
      quantity: -5,
      reason: "kiem_kho",
      note: "Điều chỉnh test thiếu tồn",
    });
    expect(adjust.error).toBeNull();
    await expectStock(secondVariant, { stock: 0, reserved: 0 });

    const movesBefore = await readMovesForOrder(orderId);
    const rejected = await changeOrder(
      orderId,
      "can_xu_ly",
      "da_xac_nhan",
      "Giữ lại hàng",
    );
    expect(rejected.data).toBeNull();
    expect(rejected.error?.message).toContain(
      "Không đủ tồn kho để giữ hàng lại cho đơn",
    );

    // Cả hai biến thể, đơn và lịch sử đều như trước; biến thể đầu đã bị hoàn tác.
    expect(await readOrder(orderId)).toMatchObject({ status: "can_xu_ly" });
    await expectStock(firstVariant, { stock: 5, reserved: 0 });
    await expectStock(secondVariant, { stock: 0, reserved: 0 });
    expect(await readMovesForOrder(orderId)).toHaveLength(movesBefore.length);
    expect(await readEvents(orderId)).toHaveLength(0);
  });

  it("can_xu_ly đã trả hàng hủy thì không cộng tồn lần nữa", async () => {
    const variant = await createVariant("cxl-huy-da-tra", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await setExpired(orderId);
    const expired = await expireOrders(1000);
    expect(expired.order_ids).toContain(orderId);
    await updateOrder(orderId, { status: "can_xu_ly" });
    const movesBefore = await readMovesForOrder(orderId);

    const result = await changeOk(
      orderId,
      "can_xu_ly",
      "da_huy",
      "Khách không chuyển khoản nữa",
    );
    expect(result).toMatchObject({
      from_status: "can_xu_ly",
      to_status: "da_huy",
      note: "Khách không chuyển khoản nữa",
    });
    expect(await readOrder(orderId)).toMatchObject({ status: "da_huy" });
    await expectStock(variant, { stock: 10, reserved: 0 });
    const movesAfter = await readMovesForOrder(orderId);
    expect(movesAfter).toHaveLength(movesBefore.length);
    expect(movesAfter.filter((move) => move.reason === "huy_don")).toHaveLength(
      0,
    );
    expect(await readEvents(orderId)).toEqual([
      expect.objectContaining({
        from_status: "can_xu_ly",
        to_status: "da_huy",
        note: "Khách không chuyển khoản nữa",
        created_by: staff.userId,
      }),
    ]);
  });

  it("bắt buộc lý do khi hủy và xử lý can_xu_ly, tối đa 500 ký tự", async () => {
    const variant = await createVariant("ly-do", 10);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 2 },
    ]);
    const tooLong = "a".repeat(ORDER_NOTE_MAX_LENGTH + 1);

    const longResult = await changeOrder(
      orderId,
      "da_xac_nhan",
      "da_huy",
      tooLong,
    );
    expect(longResult.error?.message).toContain("Lý do tối đa 500 ký tự");
    expect(longResult.data).toBeNull();
    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });

    for (const note of [null, "", "   "]) {
      const missing = await changeOrder(orderId, "da_xac_nhan", "da_huy", note);
      expect(missing.error?.message).toContain(
        "Cần ghi lý do hủy đơn hoặc xử lý đơn",
      );
      expect(missing.data).toBeNull();
    }
    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(await readMovesForOrder(orderId)).toHaveLength(1);
    expect(await readEvents(orderId)).toHaveLength(0);

    const exact = "a".repeat(ORDER_NOTE_MAX_LENGTH);
    const exactResult = await changeOk(
      orderId,
      "da_xac_nhan",
      "da_huy",
      exact,
    );
    expect(exactResult.note).toBe(exact);
    expect((await readEvents(orderId))[0]?.note).toBe(exact);
    await expectStock(variant, { stock: 10, reserved: 0 });

    const cxlVariant = await createVariant("ly-do-cxl", 5);
    const cxlOrder = await createOrder("cod", [
      { variantId: cxlVariant, quantity: 1 },
    ]);
    await updateOrder(cxlOrder, { status: "can_xu_ly" });
    for (const note of [null, "", "   "]) {
      const missing = await changeOrder(
        cxlOrder,
        "can_xu_ly",
        "da_xac_nhan",
        note,
      );
      expect(missing.error?.message).toContain(
        "Cần ghi lý do hủy đơn hoặc xử lý đơn",
      );
      expect(missing.data).toBeNull();
    }
    expect(await readOrder(cxlOrder)).toMatchObject({ status: "can_xu_ly" });
    expect(await readEvents(cxlOrder)).toHaveLength(0);

    const trimmed = await changeOk(
      cxlOrder,
      "can_xu_ly",
      "da_xac_nhan",
      "  Xử lý xong  ",
    );
    expect(trimmed.note).toBe("Xử lý xong");
    expect((await readEvents(cxlOrder))[0]?.note).toBe("Xử lý xong");
    await expectStock(cxlVariant, { stock: 4, reserved: 1 });
  });

  it("tự kiểm người làm, chủ tiệm làm được, chặn đơn không tồn tại và dữ liệu tồn lạ", async () => {
    const variant = await createVariant("quyen-t43", 10);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 2 },
    ]);

    for (const badStaff of [null, randomUUID(), customer.userId]) {
      const denied = await changeOrder(
        orderId,
        "da_xac_nhan",
        "dang_dong_goi",
        null,
        badStaff,
      );
      expect(denied.data).toBeNull();
      expect(denied.error?.message).toContain(
        "Người thực hiện không có quyền quản trị",
      );
    }
    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
    expect(await readEvents(orderId)).toHaveLength(0);

    // Chủ tiệm hợp lệ và tên người làm được ghi đúng.
    await changeOk(orderId, "da_xac_nhan", "dang_dong_goi", null, owner.userId);
    expect(await readEvents(orderId)).toEqual([
      expect.objectContaining({
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        created_by: owner.userId,
      }),
    ]);

    // Người làm gửi trạng thái cũ thì báo đúng câu, kể cả khi cặp mới sai.
    const stale = await changeOrder(
      orderId,
      "da_xac_nhan",
      "da_huy",
      "Hủy trước",
    );
    expect(stale.error?.message).toContain("Đơn vừa được người khác đổi");
    expect(stale.data).toBeNull();

    const staleOrder = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    const staleFirst = await changeOrder(
      staleOrder,
      "dang_dong_goi",
      "hoan_tat",
      null,
    );
    expect(staleFirst.error?.message).toContain(
      "Đơn vừa được người khác đổi",
    );
    expect(staleFirst.error?.message).not.toContain("Không thể chuyển đơn");
    expect(await readOrder(staleOrder)).toMatchObject({ status: "da_xac_nhan" });

    const missingId = randomUUID();
    for (const id of [missingId, null]) {
      const missing = await changeOrder(
        id as unknown as string,
        "da_xac_nhan",
        "dang_dong_goi",
        null,
      );
      expect(missing.data).toBeNull();
      expect(missing.error?.message).toContain("Không tìm thấy đơn hàng");
    }

    const oddVariant = await createVariant("ton-la", 10);
    const oddOrder = await createOrder("cod", [
      { variantId: oddVariant, quantity: 2 },
    ]);
    const oddMove = await serviceClient.from("stock_moves").insert({
      variant_id: oddVariant,
      order_id: oddOrder,
      quantity: 3,
      reason: "kiem_kho",
      note: "Dữ liệu tồn lạ trong test",
    });
    expect(oddMove.error).toBeNull();
    const oddUpdate = await serviceClient
      .from("variants")
      .update({ stock: 11 })
      .eq("id", oddVariant);
    expect(oddUpdate.error).toBeNull();
    await expectStock(oddVariant, { stock: 11, reserved: 2 });

    const invalidStock = await changeOrder(
      oddOrder,
      "da_xac_nhan",
      "dang_dong_goi",
      null,
    );
    expect(invalidStock.data).toBeNull();
    expect(invalidStock.error?.message).toContain(
      "Dữ liệu tồn của đơn không hợp lệ",
    );
    expect(await readOrder(oddOrder)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(oddVariant, { stock: 11, reserved: 2 });
    expect(await readEvents(oddOrder)).toHaveLength(0);
  });
});

describe("change_order_status: đồng thời, khóa và phân quyền database", () => {
  it("hủy hai lần cùng lúc chỉ trả tồn một lần", async () => {
    const variant = await createVariant("huy-song-song", 10);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 3 },
    ]);
    await expectStock(variant, { stock: 7, reserved: 3 });

    const [first, second] = await Promise.all([
      changeOrder(orderId, "da_xac_nhan", "da_huy", "Hủy đồng thời 1"),
      changeOrder(orderId, "da_xac_nhan", "da_huy", "Hủy đồng thời 2"),
    ]);
    const results = [first, second];
    const okResults = results.filter((result) => result.error === null);
    const failedResults = results.filter((result) => result.error !== null);

    expect(okResults).toHaveLength(1);
    expect(failedResults).toHaveLength(1);
    expect(failedResults[0].data).toBeNull();
    expect(failedResults[0].error?.message).toContain(STALE_ORDER_MESSAGE);

    expect(await readOrder(orderId)).toMatchObject({ status: "da_huy" });
    await expectStock(variant, { stock: 10, reserved: 0 });

    const huyMoves = (await readMovesForOrder(orderId)).filter(
      (move) => move.reason === "huy_don",
    );
    expect(huyMoves).toHaveLength(1);
    expect(huyMoves[0]).toMatchObject({
      variant_id: variant,
      order_id: orderId,
      quantity: 3,
      reason: "huy_don",
    });
    const events = await readEvents(orderId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      from_status: "da_xac_nhan",
      to_status: "da_huy",
      note: huyMoves[0].note,
    });
  });

  it("hai nhân viên đổi cùng lúc chỉ một người được", async () => {
    const variant = await createVariant("hai-nhan-vien", 10);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 2 },
    ]);

    const [packResult, cancelResult] = await Promise.all([
      changeOrder(
        orderId,
        "da_xac_nhan",
        "dang_dong_goi",
        null,
        staff.userId,
      ),
      changeOrder(
        orderId,
        "da_xac_nhan",
        "da_huy",
        "Hủy đồng thời",
        owner.userId,
      ),
    ]);
    const results = [packResult, cancelResult];
    expect(results.filter((result) => result.error === null)).toHaveLength(1);
    expect(results.filter((result) => result.error !== null)).toHaveLength(1);

    const failed = results.find((result) => result.error !== null)!;
    expect(failed.data).toBeNull();
    expect(failed.error?.message).toContain(STALE_ORDER_MESSAGE);

    if (packResult.error === null) {
      expect(await readOrder(orderId)).toMatchObject({
        status: "dang_dong_goi",
      });
      await expectStock(variant, { stock: 8, reserved: 2 });
      const moves = await readMovesForOrder(orderId);
      expect(moves).toHaveLength(1);
      expect(moves[0]).toMatchObject({ reason: "dat_hang", quantity: -2 });
      expect(await readEvents(orderId)).toEqual([
        expect.objectContaining({
          from_status: "da_xac_nhan",
          to_status: "dang_dong_goi",
          created_by: staff.userId,
        }),
      ]);
    } else {
      expect(cancelResult.error).toBeNull();
      expect(await readOrder(orderId)).toMatchObject({ status: "da_huy" });
      await expectStock(variant, { stock: 10, reserved: 0 });
      const huyMoves = (await readMovesForOrder(orderId)).filter(
        (move) => move.reason === "huy_don",
      );
      expect(huyMoves).toHaveLength(1);
      expect(huyMoves[0]).toMatchObject({ quantity: 2, note: "Hủy đồng thời" });
      expect(await readEvents(orderId)).toEqual([
        expect.objectContaining({
          from_status: "da_xac_nhan",
          to_status: "da_huy",
          note: "Hủy đồng thời",
          created_by: owner.userId,
        }),
      ]);
    }
  });

  it("hủy đang chờ khóa thì expire_orders bỏ qua đơn, thả khóa thì hủy thắng", async () => {
    const variant = await createVariant("huy-cho-khoa", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await setExpired(orderId);
    await expectStock(variant, { stock: 8, reserved: 2 });

    const lock = await holdOrderLock(orderId);
    let cancelSettled = false;
    const cancelPromise = changeOrder(
      orderId,
      "cho_thanh_toan",
      "da_huy",
      "Hủy lúc đang khóa",
    ).then((result) => {
      cancelSettled = true;
      return result;
    });
    let during: { expired: number; order_ids: string[] };
    try {
      await sleep(500);
      expect(cancelSettled).toBe(false);

      during = await withTimeout(
        Promise.resolve(expireOrders(1000)),
        5_000,
        "expire_orders bị treo khi đơn đang bị khóa",
      );
      expect(during.expired).toBe(0);
      expect(during.order_ids).not.toContain(orderId);
      expect(await readOrder(orderId)).toMatchObject({
        status: "cho_thanh_toan",
      });
      await expectStock(variant, { stock: 8, reserved: 2 });
    } finally {
      await lock.release();
    }

    const cancelled = await withTimeout(
      cancelPromise,
      5_000,
      "Hủy đơn không chạy sau khi thả khóa",
    );
    expect(cancelled.error).toBeNull();
    expect(await readOrder(orderId)).toMatchObject({ status: "da_huy" });
    await expectStock(variant, { stock: 10, reserved: 0 });
    const moves = await readMovesForOrder(orderId);
    expect(moves.filter((move) => move.reason === "huy_don")).toEqual([
      expect.objectContaining({
        variant_id: variant,
        order_id: orderId,
        quantity: 2,
        note: "Hủy lúc đang khóa",
      }),
    ]);
    expect(moves.filter((move) => move.reason === "het_han")).toHaveLength(0);
    expect(await readEvents(orderId)).toHaveLength(1);
  });

  it("hủy và expire_orders chạy đúng lúc: chỉ một bên thắng, không trả tồn hai lần", async () => {
    const variant = await createVariant("dua-voi-het-han", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await setExpired(orderId);
    await expectStock(variant, { stock: 8, reserved: 2 });

    const [expireResult, cancelResult] = await Promise.all([
      withTimeout(
        Promise.resolve(expireOrders(1000)),
        5_000,
        "expire_orders bị treo khi chạy đua với hủy",
      ),
      withTimeout(
        changeOrder(
          orderId,
          "cho_thanh_toan",
          "da_huy",
          "Hủy đúng lúc hết hạn",
        ),
        5_000,
        "Hủy đơn bị treo khi chạy đua với expire_orders",
      ),
    ]);

    const expireWon = expireResult.order_ids.includes(orderId);
    const moves = await readMovesForOrder(orderId);
    const reasons = moves.map((move) => move.reason);

    expect(reasons.includes("huy_don") && reasons.includes("het_han")).toBe(
      false,
    );
    await expectStock(variant, { stock: 10, reserved: 0 });

    if (expireWon) {
      expect(expireResult.expired).toBe(1);
      expect(cancelResult.error?.message).toContain(STALE_ORDER_MESSAGE);
      expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });
      expect(reasons.filter((reason) => reason === "het_han")).toHaveLength(1);
      expect(reasons.filter((reason) => reason === "huy_don")).toHaveLength(0);
      expect(await readEvents(orderId)).toHaveLength(0);
    } else {
      expect(expireResult.expired).toBe(0);
      expect(cancelResult.error).toBeNull();
      expect(await readOrder(orderId)).toMatchObject({ status: "da_huy" });
      expect(reasons.filter((reason) => reason === "huy_don")).toHaveLength(1);
      expect(reasons.filter((reason) => reason === "het_han")).toHaveLength(0);
      expect(await readEvents(orderId)).toEqual([
        expect.objectContaining({
          from_status: "cho_thanh_toan",
          to_status: "da_huy",
          note: "Hủy đúng lúc hết hạn",
        }),
      ]);
    }
  });

  it("expire_orders chạy xong trước thì hủy báo đơn vừa được người khác đổi", async () => {
    const variant = await createVariant("het-han-truoc", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await setExpired(orderId);
    const expired = await expireOrders(1000);
    expect(expired.order_ids).toContain(orderId);
    expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });

    const lateCancel = await changeOrder(
      orderId,
      "cho_thanh_toan",
      "da_huy",
      "Hủy muộn",
    );
    expect(lateCancel.data).toBeNull();
    expect(lateCancel.error?.message).toContain(STALE_ORDER_MESSAGE);
    expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });
    await expectStock(variant, { stock: 10, reserved: 0 });
    const moves = await readMovesForOrder(orderId);
    expect(moves.filter((move) => move.reason === "huy_don")).toHaveLength(0);
    expect(moves.filter((move) => move.reason === "het_han")).toHaveLength(1);
    expect(await readEvents(orderId)).toHaveLength(0);
  });

  it("anon, khách và nhân viên không gọi được hàm, không đọc hay ghi được order_events", async () => {
    const variant = await createVariant("quyen-db", 5);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    expect(await readEvents(orderId)).toHaveLength(0);

    for (const client of [anon, customer.client, staff.client]) {
      const rpcResult = await changeOrder(
        orderId,
        "da_xac_nhan",
        "dang_dong_goi",
        null,
        staff.userId,
        client,
      );
      expect(rpcResult.error).not.toBeNull();
      expect(rpcResult.data).toBeNull();

      const read = await client
        .from("order_events")
        .select("id")
        .eq("order_id", orderId);
      expect(read.error).not.toBeNull();
      expect(read.data).toBeNull();

      const write = await client.from("order_events").insert({
        order_id: orderId,
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        note: "Không được ghi",
      });
      expect(write.error).not.toBeNull();
      expect(write.data).toBeNull();
    }

    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
    expect(await readEvents(orderId)).toHaveLength(0);

    expect(
      runSql(
        "select relrowsecurity::text from pg_class where oid = 'public.order_events'::regclass;",
      ),
    ).toBe("true");
    expect(
      runSql(
        "select has_table_privilege('anon', 'public.order_events', 'select')::text || '|' || has_table_privilege('anon', 'public.order_events', 'insert')::text || '|' || has_table_privilege('authenticated', 'public.order_events', 'select')::text || '|' || has_table_privilege('authenticated', 'public.order_events', 'insert')::text || '|' || has_table_privilege('service_role', 'public.order_events', 'select')::text || '|' || has_table_privilege('service_role', 'public.order_events', 'insert')::text;",
      ),
    ).toBe("false|false|false|false|true|true");
    expect(
      runSql(
        "select has_function_privilege('anon', 'public.change_order_status(uuid, public.order_status, public.order_status, text, uuid)', 'execute')::text || '|' || has_function_privilege('authenticated', 'public.change_order_status(uuid, public.order_status, public.order_status, text, uuid)', 'execute')::text || '|' || has_function_privilege('service_role', 'public.change_order_status(uuid, public.order_status, public.order_status, text, uuid)', 'execute')::text;",
      ),
    ).toBe("false|false|true");
    expect(
      runSql(
        "select prosecdef::text || '|' || coalesce(array_to_string(proconfig, ','), '') from pg_proc where oid = 'public.change_order_status(uuid, public.order_status, public.order_status, text, uuid)'::regprocedure;",
      ),
    ).toMatch(/^true\|.*search_path=/);
  });

  it("người làm bị xóa thì lịch sử vẫn còn và hiện tài khoản đã xóa", async () => {
    const temporaryStaff = await createUserWithRole(
      "nhan_vien",
      "Nhân viên tạm",
    );
    const variant = await createVariant("tai-khoan-xoa", 5);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    await changeOk(
      orderId,
      "da_xac_nhan",
      "dang_dong_goi",
      null,
      temporaryStaff.userId,
    );
    expect((await readEvents(orderId))[0]?.created_by).toBe(
      temporaryStaff.userId,
    );

    const { error: deleteError } = await serviceClient.auth.admin.deleteUser(
      temporaryStaff.userId,
    );
    expect(deleteError).toBeNull();
    const index = createdUserIds.indexOf(temporaryStaff.userId);
    if (index >= 0) createdUserIds.splice(index, 1);

    const events = await readEvents(orderId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      from_status: "da_xac_nhan",
      to_status: "dang_dong_goi",
      created_by: null,
    });

    const detail = await getAdminOrderDetail(
      owner.client,
      () => serviceClient,
      orderId,
    );
    expect(detail.ok).toBe(true);
    if (detail.ok) {
      expect(detail.order.events[0]).toMatchObject({
        fromStatus: "da_xac_nhan",
        toStatus: "dang_dong_goi",
        actorName: ACTOR_MISSING_LABEL,
      });
      expect(detail.order.events[0]?.actorName).toBe("Tài khoản đã xóa");
    }
  });
});

describe("quản lý đơn: đọc dữ liệu, trang quản trị và server action", () => {
  let listPrefix = "";
  const listIds: string[] = [];
  let detailOrderId = "";
  let detailVariantA = "";
  let detailVariantB = "";

  beforeAll(async () => {
    listPrefix = `BS-T43-${suffix}-`;
    const baseTime = Date.UTC(2026, 11, 1, 0, 0, 0);

    for (let index = 0; index < 21; index += 1) {
      const isPhoneFixture = index === 0;
      const isNameFixture = index === 1;
      const isShipping = index === 2;
      const { data, error } = await serviceClient
        .from("orders")
        .insert({
          code: `${listPrefix}${String(index).padStart(2, "0")}`,
          idempotency_key: `t43-list-${suffix}-${index}`,
          payment_method: "cod",
          status: isShipping ? "dang_giao" : "da_xac_nhan",
          total: isPhoneFixture ? 1_025_000 : 1_000_000 + index * 1_000,
          recipient_name: isPhoneFixture
            ? "Khách Số Điện Thoại"
            : isNameFixture
              ? "Khách Tên Riêng Biệt"
              : `Khách ${index}`,
          recipient_phone: isPhoneFixture
            ? "0901234567"
            : `09870000${String(index).padStart(2, "0")}`,
          delivery: "hcm",
          address: "123 Nguyễn Trãi, Quận 1",
          note: null,
          shipping_fee: isPhoneFixture ? 25_000 : 0,
          created_at: new Date(baseTime + index * 60_000).toISOString(),
        })
        .select("id")
        .single();
      expect(error).toBeNull();
      listIds.push(data!.id);
      orderIds.add(data!.id);
    }

    detailVariantA = await createVariant("chi-tiet-a", 5);
    detailVariantB = await createVariant("chi-tiet-b", 5);
    detailOrderId = await createOrder(
      "cod",
      [
        { variantId: detailVariantA, quantity: 2 },
        { variantId: detailVariantB, quantity: 1 },
      ],
      {
        shipping_fee: 30_000,
        recipient_name: "Nguyễn Văn Nhận",
        recipient_phone: "0911222333",
        delivery: "hcm",
        address: "123 Nguyễn Trãi, Quận 1",
        note: "Giao giờ hành chính",
      },
    );
    await changeOk(
      detailOrderId,
      "da_xac_nhan",
      "dang_dong_goi",
      "Bắt đầu đóng gói",
    );
    await changeOk(
      detailOrderId,
      "dang_dong_goi",
      "dang_giao",
      "Giao ca chiều",
    );
  });

  it("lọc trạng thái, tìm mã đơn hoặc số điện thoại và phân trang ở server", async () => {
    const page1 = await listAdminOrders(staff.client, () => serviceClient, {
      q: listPrefix,
      status: "all",
      page: "1",
    });
    expect(page1.ok).toBe(true);
    if (!page1.ok) return;
    expect(page1.total).toBe(21);
    expect(page1.page).toBe(1);
    expect(page1.totalPages).toBe(2);
    expect(page1.items).toHaveLength(20);
    expect(page1.items[0]).toMatchObject({
      id: listIds[20],
      code: `${listPrefix}20`,
    });
    expect(page1.items.at(-1)).toMatchObject({
      id: listIds[1],
      code: `${listPrefix}01`,
    });

    const page2 = await listAdminOrders(staff.client, () => serviceClient, {
      q: listPrefix,
      status: "all",
      page: "2",
    });
    expect(page2.ok).toBe(true);
    if (!page2.ok) return;
    expect(page2.total).toBe(21);
    expect(page2.page).toBe(2);
    expect(page2.totalPages).toBe(2);
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0]).toMatchObject({
      id: listIds[0],
      code: `${listPrefix}00`,
      status: "da_xac_nhan",
      recipientName: "Khách Số Điện Thoại",
      recipientPhone: "0901234567",
      delivery: "hcm",
      total: 1_025_000,
    });

    const beyond = await listAdminOrders(staff.client, () => serviceClient, {
      q: listPrefix,
      status: "all",
      page: "99",
    });
    expect(beyond.ok).toBe(true);
    if (!beyond.ok) return;
    expect(beyond.page).toBe(1);
    expect(beyond.items).toHaveLength(20);
    expect(beyond.items[0].id).toBe(listIds[20]);

    const filtered = await listAdminOrders(staff.client, () => serviceClient, {
      q: listPrefix,
      status: "dang_giao",
      page: "1",
    });
    expect(filtered.ok).toBe(true);
    if (!filtered.ok) return;
    expect(filtered.total).toBe(1);
    expect(filtered.items).toHaveLength(1);
    expect(filtered.items[0]).toMatchObject({
      id: listIds[2],
      status: "dang_giao",
    });

    const byCode = await listAdminOrders(staff.client, () => serviceClient, {
      q: `${listPrefix}05`,
    });
    expect(byCode.ok).toBe(true);
    if (byCode.ok) {
      expect(byCode.total).toBe(1);
      expect(byCode.items[0].id).toBe(listIds[5]);
    }

    for (const phoneQuery of ["0901 234 567", "+84 901 234 567"]) {
      const byPhone = await listAdminOrders(staff.client, () => serviceClient, {
        q: phoneQuery,
      });
      expect(byPhone.ok).toBe(true);
      if (byPhone.ok) {
        expect(byPhone.total).toBe(1);
        expect(byPhone.items[0].id).toBe(listIds[0]);
      }
    }

    // Tên người nhận không phải mã đơn hay số điện thoại nên không tìm ra.
    const byName = await listAdminOrders(staff.client, () => serviceClient, {
      q: "Khách Tên Riêng Biệt",
    });
    expect(byName.ok).toBe(true);
    if (byName.ok) {
      expect(byName.total).toBe(0);
      expect(byName.items).toEqual([]);
    }

    const badQuery = await listAdminOrders(staff.client, () => serviceClient, {
      q: listPrefix,
      status: "khong-co",
      page: "abc",
    });
    expect(badQuery.ok).toBe(true);
    if (badQuery.ok) {
      expect(badQuery.query).toEqual({
        q: listPrefix,
        status: "all",
        page: 1,
      });
      expect(badQuery.total).toBe(21);
      expect(badQuery.page).toBe(1);
    }
  });

  it("getAdminOrderDetail trả đủ người nhận, món, tiền và lịch sử mới nhất trước", async () => {
    const result = await getAdminOrderDetail(
      staff.client,
      () => serviceClient,
      detailOrderId,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.order).toMatchObject({
      id: detailOrderId,
      status: "dang_giao",
      paymentMethod: "cod",
      shippingFee: 30_000,
      subtotal: 3_000_000,
      total: 3_030_000,
      recipientName: "Nguyễn Văn Nhận",
      recipientPhone: "0911222333",
      delivery: "hcm",
      address: "123 Nguyễn Trãi, Quận 1",
      note: "Giao giờ hành chính",
    });
    expect(result.order.items).toHaveLength(2);
    expect(result.order.items.map((item) => item.variantName)).toEqual([
      "Biến thể chi-tiet-a",
      "Biến thể chi-tiet-b",
    ]);
    expect(result.order.items[0]).toMatchObject({
      productName: expect.stringContaining("chi-tiet-a"),
      quantity: 2,
      unitPrice: 1_000_000,
      lineTotal: 2_000_000,
    });
    expect(result.order.items[1]).toMatchObject({
      productName: expect.stringContaining("chi-tiet-b"),
      quantity: 1,
      unitPrice: 1_000_000,
      lineTotal: 1_000_000,
    });
    expect(result.order.events).toHaveLength(2);
    expect(result.order.events[0]).toMatchObject({
      fromStatus: "dang_dong_goi",
      toStatus: "dang_giao",
      note: "Giao ca chiều",
      actorName: "Nhân viên T43",
    });
    expect(result.order.events[1]).toMatchObject({
      fromStatus: "da_xac_nhan",
      toStatus: "dang_dong_goi",
      note: "Bắt đầu đóng gói",
      actorName: "Nhân viên T43",
    });
    expect(new Date(result.order.createdAt).getTime()).not.toBeNaN();
  });

  it("getAdminOrderDetail báo không tìm thấy với mã sai hoặc đơn không tồn tại", async () => {
    const spy = vi.fn(() => serviceClient);
    const invalidId = await getAdminOrderDetail(
      staff.client,
      spy,
      "khong-phai-uuid",
    );
    expect(invalidId).toEqual({
      ok: false,
      notFound: true,
      error: ORDER_NOT_FOUND_MESSAGE,
    });
    expect(spy).not.toHaveBeenCalled();

    const missing = await getAdminOrderDetail(
      staff.client,
      spy,
      randomUUID(),
    );
    expect(missing).toEqual({
      ok: false,
      notFound: true,
      error: ORDER_NOT_FOUND_MESSAGE,
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("người chưa đăng nhập và khách bị từ chối trước khi tạo service client", async () => {
    const guest = createAuthClient();
    for (const [client, reason] of [
      [guest, "unauthenticated"],
      [customer.client, "forbidden"],
    ] as const) {
      const spy = vi.fn(() => serviceClient);
      await expect(
        listAdminOrders(client, spy, { q: listPrefix }),
      ).rejects.toSatisfy(
        (error: unknown) =>
          error instanceof AdminAccessError && error.reason === reason,
      );
      expect(spy).not.toHaveBeenCalled();

      await expect(
        getAdminOrderDetail(client, spy, listIds[0]),
      ).rejects.toSatisfy(
        (error: unknown) =>
          error instanceof AdminAccessError && error.reason === reason,
      );
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it("server action từ chối người chưa đăng nhập và khách, không tạo service client", async () => {
    const guest = createAuthClient();
    for (const [client, reason] of [
      [guest, "unauthenticated"],
      [customer.client, "forbidden"],
    ] as const) {
      activeServerClient = client;
      serviceFactoryCalls.count = 0;
      await expect(
        changeOrderStatusAction(
          detailOrderId,
          INITIAL_ORDER_ACTION_STATE,
          statusForm({
            fromStatus: "dang_giao",
            toStatus: "hoan_tat",
            note: "",
          }),
        ),
      ).rejects.toSatisfy(
        (error: unknown) =>
          error instanceof AdminAccessError && error.reason === reason,
      );
      expect(revalidatePathMock).not.toHaveBeenCalled();
      expect(serviceFactoryCalls.count).toBe(0);
    }
    expect(await readOrder(detailOrderId)).toMatchObject({
      status: "dang_giao",
    });
  });

  it("nhân viên đổi trạng thái thành công qua server action và làm mới hai trang", async () => {
    const variant = await createVariant("action-thanh-cong", 5);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 2 },
    ]);
    activeServerClient = staff.client;

    const state = await changeOrderStatusAction(
      orderId,
      INITIAL_ORDER_ACTION_STATE,
      statusForm({
        fromStatus: "da_xac_nhan",
        toStatus: "dang_dong_goi",
        note: "  Đóng gói ca sáng  ",
      }),
    );
    expect(state).toEqual({
      status: "success",
      message: "Đã chuyển đơn sang “Đang đóng gói”.",
    });
    expect(revalidatePathMock.mock.calls).toEqual([
      ["/admin/don-hang"],
      [`/admin/don-hang/${orderId}`],
    ]);
    expect(serviceFactoryCalls.count).toBe(1);

    expect(await readOrder(orderId)).toMatchObject({
      status: "dang_dong_goi",
    });
    await expectStock(variant, { stock: 3, reserved: 2 });
    expect(await readEvents(orderId)).toEqual([
      expect.objectContaining({
        from_status: "da_xac_nhan",
        to_status: "dang_dong_goi",
        note: "Đóng gói ca sáng",
        created_by: staff.userId,
      }),
    ]);
  });

  it("server action báo lỗi kiểm dữ liệu, cặp sai, đơn vừa đổi và đơn mất", async () => {
    const variant = await createVariant("action-loi", 5);
    const orderId = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    activeServerClient = staff.client;

    const missingNote = await changeOrderStatusAction(
      orderId,
      INITIAL_ORDER_ACTION_STATE,
      statusForm({
        fromStatus: "da_xac_nhan",
        toStatus: "da_huy",
        note: "   ",
      }),
    );
    expect(missingNote).toEqual({
      status: "error",
      message: "Kiểm tra lại thông tin đổi trạng thái.",
      fieldErrors: { note: "Cần ghi lý do hủy đơn." },
      values: { fromStatus: "da_xac_nhan", toStatus: "da_huy", note: "   " },
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
    expect(serviceFactoryCalls.count).toBe(0);

    revalidatePathMock.mockClear();
    serviceFactoryCalls.count = 0;
    const longNote = "a".repeat(ORDER_NOTE_MAX_LENGTH + 1);
    const tooLong = await changeOrderStatusAction(
      orderId,
      INITIAL_ORDER_ACTION_STATE,
      statusForm({
        fromStatus: "da_xac_nhan",
        toStatus: "da_huy",
        note: longNote,
      }),
    );
    expect(tooLong).toEqual({
      status: "error",
      message: "Kiểm tra lại thông tin đổi trạng thái.",
      fieldErrors: { note: ORDER_NOTE_TOO_LONG_MESSAGE },
      values: {
        fromStatus: "da_xac_nhan",
        toStatus: "da_huy",
        note: longNote,
      },
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
    expect(serviceFactoryCalls.count).toBe(0);

    revalidatePathMock.mockClear();
    serviceFactoryCalls.count = 0;
    const badPair = await changeOrderStatusAction(
      orderId,
      INITIAL_ORDER_ACTION_STATE,
      statusForm({
        fromStatus: "da_xac_nhan",
        toStatus: "dang_giao",
        note: "",
      }),
    );
    expect(badPair).toEqual({
      status: "error",
      message: "Không thể chuyển đơn sang trạng thái này.",
      values: { fromStatus: "da_xac_nhan", toStatus: "dang_giao", note: "" },
    });
    expect(revalidatePathMock).not.toHaveBeenCalled();
    expect(serviceFactoryCalls.count).toBe(1);

    revalidatePathMock.mockClear();
    serviceFactoryCalls.count = 0;
    const stale = await changeOrderStatusAction(
      orderId,
      INITIAL_ORDER_ACTION_STATE,
      statusForm({
        fromStatus: "dang_dong_goi",
        toStatus: "dang_giao",
        note: "",
      }),
    );
    expect(stale).toEqual({
      status: "error",
      message: STALE_ORDER_MESSAGE,
      values: { fromStatus: "dang_dong_goi", toStatus: "dang_giao", note: "" },
    });
    expect(revalidatePathMock.mock.calls).toEqual([
      ["/admin/don-hang"],
      [`/admin/don-hang/${orderId}`],
    ]);
    expect(serviceFactoryCalls.count).toBe(1);

    revalidatePathMock.mockClear();
    serviceFactoryCalls.count = 0;
    const missingId = randomUUID();
    const notFoundState = await changeOrderStatusAction(
      missingId,
      INITIAL_ORDER_ACTION_STATE,
      statusForm({
        fromStatus: "da_xac_nhan",
        toStatus: "dang_dong_goi",
        note: "",
      }),
    );
    expect(notFoundState).toEqual({
      status: "error",
      message: ORDER_NOT_FOUND_MESSAGE,
      values: { fromStatus: "da_xac_nhan", toStatus: "dang_dong_goi", note: "" },
    });
    expect(revalidatePathMock.mock.calls).toEqual([
      ["/admin/don-hang"],
      [`/admin/don-hang/${missingId}`],
    ]);
    expect(serviceFactoryCalls.count).toBe(1);

    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(variant, { stock: 4, reserved: 1 });
    expect(await readEvents(orderId)).toHaveLength(0);
  });

  it("hai trang quản trị tự chuyển hướng người chưa đăng nhập và khách", async () => {
    const guest = createAuthClient();
    activeServerClient = guest;
    await expect(
      AdminOrdersPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow(
      "REDIRECT:/tai-khoan/dang-nhap?next=/admin/don-hang",
    );
    await expect(
      AdminOrderDetailPage({ params: Promise.resolve({ id: detailOrderId }) }),
    ).rejects.toThrow(
      `REDIRECT:/tai-khoan/dang-nhap?next=/admin/don-hang/${detailOrderId}`,
    );
    expect(serviceFactoryCalls.count).toBe(0);

    activeServerClient = customer.client;
    await expect(
      AdminOrdersPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("REDIRECT:/tai-khoan?loi=khong-co-quyen");
    await expect(
      AdminOrderDetailPage({ params: Promise.resolve({ id: detailOrderId }) }),
    ).rejects.toThrow("REDIRECT:/tai-khoan?loi=khong-co-quyen");
    expect(serviceFactoryCalls.count).toBe(0);
  });

  it("trang /admin/don-hang hiện bộ lọc, danh sách, phân trang và nút xem chi tiết", async () => {
    activeServerClient = staff.client;

    const page1 = await AdminOrdersPage({
      searchParams: Promise.resolve({ q: listPrefix }),
    });
    const html1 = plainHtml(renderToStaticMarkup(page1));
    expect(html1).toContain("Tổng 21 đơn · Trang 1 / 2");
    expect(html1).toContain(`${listPrefix}20`);
    expect(html1).toContain(`href="/admin/don-hang/${listIds[20]}"`);
    expect(html1).toContain(
      `href="/admin/don-hang?q=${listPrefix}&amp;trang=2"`,
    );
    expect(html1).toContain("Trang sau →");
    expect(html1).not.toContain(`href="/admin/don-hang/${listIds[0]}"`);

    const page2 = await AdminOrdersPage({
      searchParams: Promise.resolve({ q: listPrefix, trang: "2" }),
    });
    const html2 = plainHtml(renderToStaticMarkup(page2));
    expect(html2).toContain("Tổng 21 đơn · Trang 2 / 2");
    expect(html2).toContain(`${listPrefix}00`);
    expect(html2).toContain(`href="/admin/don-hang/${listIds[0]}"`);
    expect(html2).toContain(`href="/admin/don-hang?q=${listPrefix}"`);
    expect(html2).toContain("← Trang trước");
    expect(html2).not.toContain("Trang sau →");

    const page99 = await AdminOrdersPage({
      searchParams: Promise.resolve({ q: listPrefix, trang: "99" }),
    });
    const html99 = plainHtml(renderToStaticMarkup(page99));
    expect(html99).toContain("Tổng 21 đơn · Trang 1 / 2");
    expect(html99).toContain(`${listPrefix}20`);
    expect(html99).not.toContain(`href="/admin/don-hang/${listIds[0]}"`);

    const filtered = await AdminOrdersPage({
      searchParams: Promise.resolve({
        q: listPrefix,
        "trang-thai": "dang_giao",
        trang: "1",
      }),
    });
    const htmlFiltered = plainHtml(renderToStaticMarkup(filtered));
    expect(htmlFiltered).toContain("Tổng 1 đơn · Trang 1 / 1");
    expect(htmlFiltered).toContain(`${listPrefix}02`);
    expect(htmlFiltered).not.toContain(`${listPrefix}20`);
    expect(htmlFiltered).toContain("Xóa lọc");
    expect(htmlFiltered).not.toContain("Trang sau →");
  });

  it("trang chi tiết hiện đủ thông tin, lịch sử và chỉ nút hợp lệ với trạng thái", async () => {
    activeServerClient = staff.client;
    const detail = await getAdminOrderDetail(
      staff.client,
      () => serviceClient,
      detailOrderId,
    );
    expect(detail.ok).toBe(true);
    if (!detail.ok) return;

    const page = await AdminOrderDetailPage({
      params: Promise.resolve({ id: detailOrderId }),
    });
    const html = plainHtml(renderToStaticMarkup(page));

    expect(html).toContain(`Đơn ${detail.order.code}`);
    expect(html).toContain("Nguyễn Văn Nhận");
    expect(html).toContain("0911222333");
    expect(html).toContain("Giao trong TP. Hồ Chí Minh");
    expect(html).toContain("123 Nguyễn Trãi, Quận 1");
    expect(html).toContain("Giao giờ hành chính");
    expect(html).toContain("COD");
    expect(html).toContain(formatVietnamDateTime(detail.order.createdAt));
    expect(html).toContain("href=\"/admin/don-hang\"");

    for (const item of detail.order.items) {
      expect(html).toContain(item.productName);
      expect(html).toContain(item.variantName);
      expect(html).toContain(`SKU: ${item.sku}`);
      expect(html).toContain(formatVnd(item.lineTotal));
    }
    expect(html).toContain(formatVnd(3_000_000));
    expect(html).toContain(formatVnd(30_000));
    expect(html).toContain(formatVnd(3_030_000));

    expect(html).toContain("Đang đóng gói → Đang giao");
    expect(html).toContain("Đã xác nhận → Đang đóng gói");
    expect(html).toContain("Người thực hiện: Nhân viên T43");
    expect(html).toContain("Lý do: Giao ca chiều");
    expect(html).toContain("Lý do: Bắt đầu đóng gói");
    expect(html).toContain(
      formatVietnamDateTime(detail.order.events[0]!.createdAt),
    );

    expect(html).toContain('value="hoan_tat"');
    expect(html).toContain("Hoàn tất giao hàng");
    expect(html).toContain('value="da_huy"');
    expect(html).toContain("Hủy đơn");
    expect(html).not.toContain('value="dang_dong_goi"');
    expect(html).not.toContain('value="da_xac_nhan"');
    expect(html).not.toContain("Xác nhận hủy đơn");
  });

  it("trang chi tiết gọi notFound với mã sai hoặc đơn không tồn tại", async () => {
    activeServerClient = staff.client;
    for (const id of ["khong-phai-uuid", randomUUID()]) {
      await expect(
        AdminOrderDetailPage({ params: Promise.resolve({ id }) }),
      ).rejects.toThrow("NOT_FOUND");
    }
    expect(notFoundMock).toHaveBeenCalledTimes(2);
  });

  it("tổng stock_moves của mọi biến thể fixture luôn bằng stock", async () => {
    expect(variantIds.length).toBeGreaterThan(0);
    const { data: variants, error: variantError } = await serviceClient
      .from("variants")
      .select("id, stock, reserved")
      .in("id", variantIds);
    expect(variantError).toBeNull();

    const { data: moves, error: moveError } = await serviceClient
      .from("stock_moves")
      .select("variant_id, quantity")
      .in("variant_id", variantIds);
    expect(moveError).toBeNull();

    const totals = new Map<string, number>();
    for (const move of moves ?? []) {
      totals.set(
        move.variant_id,
        (totals.get(move.variant_id) ?? 0) + move.quantity,
      );
    }

    expect(variants).toHaveLength(variantIds.length);
    for (const variant of variants ?? []) {
      expect(totals.get(variant.id) ?? 0, variant.id).toBe(variant.stock);
      expect(variant.reserved).toBeGreaterThanOrEqual(0);
      expect(variant.reserved).toBeLessThanOrEqual(variant.stock);
    }
  });
});
