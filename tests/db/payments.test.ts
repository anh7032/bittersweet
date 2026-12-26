import {
  execFileSync,
  execSync,
  type ChildProcess,
} from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import AdminOrderDetailPage from "@/app/admin/don-hang/[id]/page";
import { POST as payosWebhook } from "@/app/api/webhooks/payos/route";
import { getAdminOrderDetail } from "@/lib/admin-orders";
import type { Database } from "@/lib/database.types";
import { createPublicClient } from "@/lib/db";
import { formatVnd } from "@/lib/money";
import { switchOrderToCod } from "@/lib/orders";
import {
  getOrCreatePaymentLink,
  PAYOS_API_BASE_URL,
  PAYOS_CONNECTION_ERROR_MESSAGE,
  PAYOS_DESCRIPTION_TOO_LONG_MESSAGE,
  PAYOS_INVALID_RESPONSE_MESSAGE,
  PAYOS_NOT_CONFIGURED_MESSAGE,
  PAYOS_ORDER_EXPIRED_MESSAGE,
  PAYOS_ORDER_INVALID_MESSAGE,
  PAYOS_ORDER_NOT_FOUND_MESSAGE,
  PAYOS_ORDER_NOT_PAYABLE_MESSAGE,
  PAYOS_RESPONSE_ERROR_MESSAGE,
  PAYOS_TIMEOUT_MESSAGE,
  signPaymentLinkInput,
  signPayosWebhookData,
} from "@/lib/payos";
import { ACTOR_MISSING_LABEL, ACTOR_SYSTEM_LABEL } from "@/lib/stock";

type OrderStatus = Database["public"]["Enums"]["order_status"];
type PaymentMethod = Database["public"]["Enums"]["payment_method"];
type OrderUpdate = Database["public"]["Tables"]["orders"]["Update"];
type TestUser = {
  userId: string;
  email: string;
  client: SupabaseClient<Database>;
};
type MarkPaidResult = {
  duplicate: boolean;
  order_id: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  amount: number;
  paid_at: string;
};
type SwitchCodResult = {
  order_id: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  payment_method: PaymentMethod;
  created_at: string;
};

const TEST_PASSWORD = "matkhau123";
const CHECKSUM_KEY =
  "1a54716c8f0efb2744fb28b6e38b25da7f67a925d98bc1c18bd8faaecadd7675";
const SAMPLE_SIGNATURE =
  "412e915d2871504ed31be63c8f62a149a4410d34c4c42affc9006ef9917eaa03";
const PAYOS_CLIENT_ID = "client-test";
const PAYOS_API_KEY = "api-test";
const SITE_URL = "https://bittersweet.test";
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

const PAYOS_ENV_KEYS = [
  "PAYOS_CLIENT_ID",
  "PAYOS_API_KEY",
  "PAYOS_CHECKSUM_KEY",
] as const;

const nativeFetch = globalThis.fetch.bind(globalThis);

let activeServerClient: SupabaseClient<Database> | null = null;
let serviceClient: SupabaseClient<Database>;
let serviceOverride: unknown = null;
let anon: SupabaseClient<Database>;
let staff: TestUser;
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

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  notFound: notFoundMock,
  usePathname: () => "/admin/don-hang",
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => {
    if (!activeServerClient) {
      throw new Error("Thiếu phiên server trong test");
    }
    return activeServerClient;
  },
  createServiceSupabaseClient: () =>
    (serviceOverride ?? serviceClient) as SupabaseClient<Database>,
}));

let apiUrl = "";
let anonKey = "";
let suffix = "";
let categoryId = "";
let dbContainer = "";
let initialCronJob = "";
let variantSeq = 0;
let savedPayosEnv: Record<string, string | undefined> = {};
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
  const email = `t31-${role}-${randomUUID().slice(0, 8)}@vidu.test`;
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

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

type FetchHandler = (
  url: string,
  init?: RequestInit,
) => Response | Promise<Response>;

/**
 * Mọi request trong test đi qua router này: payOS chỉ được giả lập, Supabase
 * local vẫn dùng mạng thật ở localhost; mọi domain khác đều bị chặn để không
 * lỡ gọi payOS thật hay ra mạng ngoài.
 */
function installFetch(handler?: FetchHandler) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      if (url.startsWith(PAYOS_API_BASE_URL)) {
        if (!handler) {
          throw new Error("Không được gọi payOS thật trong test");
        }
        return handler(url, init);
      }
      if (url.startsWith(apiUrl)) {
        return nativeFetch(input, init);
      }
      throw new Error(`Không được gọi mạng ngoài trong test: ${url}`);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function payosCalls(fetchMock: ReturnType<typeof installFetch>) {
  return fetchMock.mock.calls.filter(([input]) =>
    urlOf(input).startsWith(PAYOS_API_BASE_URL),
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function payosLinkResponse(overrides: Record<string, unknown> = {}) {
  return jsonResponse({
    code: "00",
    desc: "success",
    success: true,
    data: {
      paymentLinkId: "pl-test-1",
      checkoutUrl: "https://pay.payos.vn/web/pl-test-1",
      qrCode: "qr-test-1",
      status: "PENDING",
      ...overrides,
    },
  });
}

async function createVariant(label: string, stock: number): Promise<string> {
  variantSeq += 1;
  const uniqueLabel = `${label}-${variantSeq}`;

  const { data: product, error: productError } = await serviceClient
    .from("products")
    .insert({
      category_id: categoryId,
      name: `Sản phẩm T31 ${uniqueLabel}`,
      slug: `t31-${uniqueLabel}-${suffix}`.toLowerCase(),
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
      sku: `T31-${uniqueLabel}-${suffix}`,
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
    p_idempotency_key: `t31-${randomUUID()}`,
    p_payment_method: paymentMethod,
    p_items: items,
  });
  expect(error).toBeNull();
  const order = data as unknown as { id: string; total: number };
  orderIds.add(order.id);

  const shippingFee = overrides.shipping_fee ?? 0;
  const patch: OrderUpdate = {
    recipient_name: "Khách T31",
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

async function readOrder(orderId: string) {
  const { data, error } = await serviceClient
    .from("orders")
    .select(
      "id, code, payment_code, payment_method, status, total, shipping_fee, expires_at, payment_link_id, checkout_url, qr_code, created_at, recipient_name, recipient_phone, delivery, address, note",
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
    .select("id, variant_id, order_id, quantity, reason, note, created_by")
    .eq("order_id", orderId)
    .order("id", { ascending: true });
  expect(error).toBeNull();
  return data ?? [];
}

async function readVariantMoves(variantId: string) {
  const { data, error } = await serviceClient
    .from("stock_moves")
    .select("id, variant_id, order_id, quantity, reason, note")
    .eq("variant_id", variantId)
    .order("id", { ascending: true });
  expect(error).toBeNull();
  return data ?? [];
}

async function readEvents(orderId: string) {
  const { data, error } = await serviceClient
    .from("order_events")
    .select(
      "id, order_id, from_status, to_status, note, created_by, is_system, created_at",
    )
    .eq("order_id", orderId)
    .order("id", { ascending: true });
  expect(error).toBeNull();
  return data ?? [];
}

async function readPayments(orderId?: string) {
  let query = serviceClient
    .from("payments")
    .select("id, order_id, reference, amount, paid_at, created_at")
    .order("id", { ascending: true });
  if (orderId) {
    query = query.eq("order_id", orderId);
  }
  const { data, error } = await query;
  expect(error).toBeNull();
  return data ?? [];
}

async function expectStock(
  variantId: string,
  expected: { stock: number; reserved: number },
) {
  expect(await readVariant(variantId)).toEqual(expected);

  const moves = await readVariantMoves(variantId);
  const total = moves.reduce((sum, move) => sum + move.quantity, 0);
  expect(total).toBe(expected.stock);
}

async function markPaid(
  orderId: string,
  reference: string,
  amount: number,
  paidAt = new Date().toISOString(),
) {
  const { data, error } = await serviceClient.rpc("mark_paid", {
    p_order_id: orderId,
    p_reference: reference,
    p_amount: amount,
    p_paid_at: paidAt,
  });
  return {
    data: data as unknown as MarkPaidResult | null,
    error,
  };
}

async function markPaidOk(
  orderId: string,
  reference: string,
  amount: number,
  paidAt = new Date().toISOString(),
): Promise<MarkPaidResult> {
  const { data, error } = await markPaid(orderId, reference, amount, paidAt);
  expect(error).toBeNull();
  expect(data).not.toBeNull();
  return data!;
}

function newReference(label = "gd"): string {
  return `T31-${label}-${randomUUID().slice(0, 8)}`;
}

async function switchToCod(orderId: string) {
  const { data, error } = await serviceClient.rpc("switch_order_to_cod", {
    p_order_id: orderId,
  });
  return { data: data as unknown as SwitchCodResult | null, error };
}

async function changeOrder(
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  note: string | null,
) {
  return serviceClient.rpc("change_order_status", {
    p_order_id: orderId,
    p_from: from,
    p_to: to,
    p_note: note as unknown as string,
    p_staff: staff.userId,
  });
}

async function changeOk(
  orderId: string,
  from: OrderStatus,
  to: OrderStatus,
  note: string | null,
) {
  const { data, error } = await changeOrder(orderId, from, to, note);
  expect(error).toBeNull();
  return data as unknown as {
    order_id: string;
    from_status: OrderStatus;
    to_status: OrderStatus;
    note: string | null;
  };
}

async function expireOrders(limit = 1000) {
  const { data, error } = await serviceClient.rpc("expire_orders", {
    p_limit: limit,
  });
  expect(error).toBeNull();
  return data as unknown as { expired: number; order_ids: string[] };
}

function plainHtml(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

function signedWebhookPayload(
  order: { payment_code: number; total: number },
  overrides: Record<string, unknown> = {},
) {
  const data = {
    orderCode: order.payment_code,
    amount: order.total,
    description: `BS${order.payment_code}`,
    accountNumber: "12345678",
    reference: newReference("webhook"),
    transactionDateTime: "2026-12-26 10:30:00",
    currency: "VND",
    paymentLinkId: "pl-webhook-test",
    code: "00",
    desc: "Thành công",
    ...overrides,
  };
  return {
    code: "00",
    desc: "success",
    success: true,
    data,
    signature: signPayosWebhookData(data, CHECKSUM_KEY),
  };
}

function samplePayosWebhook() {
  const data = {
    orderCode: 123,
    amount: 3000,
    description: "VQRIO123",
    accountNumber: "12345678",
    reference: "TF230204212323",
    transactionDateTime: "2023-02-04 18:25:00",
    currency: "VND",
    paymentLinkId: "124c33293c43417ab7879e14c8d9eb18",
    code: "00",
    desc: "Thành công",
    counterAccountBankId: "",
    counterAccountBankName: "",
    counterAccountName: "",
    counterAccountNumber: "",
    virtualAccountName: "",
    virtualAccountNumber: "",
  };
  return {
    code: "00",
    desc: "success",
    success: true,
    data,
    signature: signPayosWebhookData(data, CHECKSUM_KEY),
  };
}

function callWebhook(payload: unknown): Promise<Response> {
  return payosWebhook(
    new Request("http://127.0.0.1:3210/api/webhooks/payos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }),
  );
}

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  process.env.NEXT_PUBLIC_SUPABASE_URL = apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = env.serviceRoleKey;
  process.env.NEXT_PUBLIC_SITE_URL = SITE_URL;

  savedPayosEnv = {};
  for (const key of PAYOS_ENV_KEYS) {
    savedPayosEnv[key] = process.env[key];
  }
  process.env.PAYOS_CLIENT_ID = PAYOS_CLIENT_ID;
  process.env.PAYOS_API_KEY = PAYOS_API_KEY;
  process.env.PAYOS_CHECKSUM_KEY = CHECKSUM_KEY;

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
    .insert({
      name: `Danh mục T31 ${suffix}`,
      slug: `danh-muc-t31-${suffix.toLowerCase()}`,
    })
    .select("id")
    .single();
  expect(categoryError).toBeNull();
  categoryId = category!.id;

  staff = await createUserWithRole("nhan_vien", "Nhân viên T31");
  customer = await createUserWithRole("khach", "Khách T31");
});

beforeEach(() => {
  vi.clearAllMocks();
  activeServerClient = null;
  serviceOverride = null;
  process.env.NEXT_PUBLIC_SITE_URL = SITE_URL;
  process.env.PAYOS_CLIENT_ID = PAYOS_CLIENT_ID;
  process.env.PAYOS_API_KEY = PAYOS_API_KEY;
  process.env.PAYOS_CHECKSUM_KEY = CHECKSUM_KEY;
  installFetch();
});

afterEach(() => {
  serviceOverride = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  for (const child of activeLocks) {
    child.kill();
  }
  activeLocks.clear();

  if (!serviceClient) return;

  const ids = [...orderIds];
  if (ids.length > 0) {
    await serviceClient.from("payments").delete().in("order_id", ids);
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
      // Tài khoản tạm có thể đã bị xoá trong test.
    }
  }

  if (dbContainer) {
    runSql(RESCHEDULE_CRON_SQL);
  }

  for (const key of PAYOS_ENV_KEYS) {
    if (savedPayosEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = savedPayosEnv[key];
    }
  }
});

describe("schema thanh toán, quyền và RLS", () => {
  it("payments đúng cột, có RLS; không lưu tên hay số tài khoản người chuyển", () => {
    const columns = runSql(
      "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'payments';",
    );
    expect(columns).toBe(
      "id,order_id,reference,amount,paid_at,created_at",
    );
    expect(
      runSql(
        "select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'payments' and (column_name ilike '%account%' or column_name ilike '%name%' or column_name ilike '%bank%');",
      ),
    ).toBe("0");
    expect(
      runSql(
        "select relrowsecurity::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'payments';",
      ),
    ).toBe("true");
    expect(
      runSql(
        "select count(*) from pg_constraint where contype = 'u' and conrelid = 'public.payments'::regclass and conname = 'payments_reference_key';",
      ),
    ).toBe("1");
    expect(
      runSql(
        "select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'order_events' and column_name = 'is_system' and data_type = 'boolean' and is_nullable = 'NO' and column_default = 'false';",
      ),
    ).toBe("1");
  });

  it("orders có payment_code bắt đầu từ 100000, cột link mặc định null, mã không trùng", async () => {
    const variant = await createVariant("ma-don", 10);
    const orderA = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const orderB = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const orderC = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);

    const rowA = await readOrder(orderA);
    const rowB = await readOrder(orderB);
    const rowC = await readOrder(orderC);

    for (const row of [rowA, rowB, rowC]) {
      expect(typeof row.payment_code).toBe("number");
      expect(Number.isInteger(row.payment_code)).toBe(true);
      expect(row.payment_code).toBeGreaterThanOrEqual(100000);
      expect(row.payment_link_id).toBeNull();
      expect(row.checkout_url).toBeNull();
      expect(row.qr_code).toBeNull();
    }
    expect(new Set([rowA.payment_code, rowB.payment_code, rowC.payment_code]).size).toBe(3);

    expect(
      runSql(
        "select start_value::text || '|' || (last_value >= 100000)::text from pg_sequences where schemaname = 'public' and sequencename = 'order_payment_code_seq';",
      ),
    ).toBe("100000|true");

    const duplicate = await serviceClient
      .from("orders")
      .update({ payment_code: rowB.payment_code })
      .eq("id", rowA.id);
    expect(duplicate.error).not.toBeNull();
  });

  it("quyền bảng, hàm và sequence: anon/authenticated bị chặn, service_role đúng", () => {
    const tablePriv = (role: string, priv: string) =>
      runSql(
        `select has_table_privilege('${role}', 'public.payments', '${priv}')::text;`,
      );
    for (const role of ["anon", "authenticated"]) {
      for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
        expect(tablePriv(role, priv), `${role} ${priv}`).toBe("false");
      }
      expect(
        runSql(
          `select has_function_privilege('${role}', 'public.mark_paid(uuid,text,integer,timestamptz)', 'EXECUTE')::text;`,
        ),
      ).toBe("false");
      expect(
        runSql(
          `select has_function_privilege('${role}', 'public.switch_order_to_cod(uuid)', 'EXECUTE')::text;`,
        ),
      ).toBe("false");
      for (const seq of ["order_payment_code_seq", "payments_id_seq"]) {
        expect(
          runSql(
            `select has_sequence_privilege('${role}', 'public.${seq}', 'USAGE')::text;`,
          ),
        ).toBe("false");
      }
    }

    expect(tablePriv("service_role", "SELECT")).toBe("true");
    expect(tablePriv("service_role", "INSERT")).toBe("true");
    expect(tablePriv("service_role", "DELETE")).toBe("true");
    expect(tablePriv("service_role", "UPDATE")).toBe("false");
    expect(
      runSql(
        "select has_function_privilege('service_role', 'public.mark_paid(uuid,text,integer,timestamptz)', 'EXECUTE')::text;",
      ),
    ).toBe("true");
    expect(
      runSql(
        "select has_function_privilege('service_role', 'public.switch_order_to_cod(uuid)', 'EXECUTE')::text;",
      ),
    ).toBe("true");
    expect(
      runSql(
        "select has_sequence_privilege('service_role', 'public.order_payment_code_seq', 'USAGE')::text;",
      ),
    ).toBe("true");

    for (const fn of ["mark_paid", "switch_order_to_cod"]) {
      const def = runSql(
        `select p.prosecdef::text || '|' || coalesce(array_to_string(p.proconfig, ','), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = '${fn}';`,
      );
      expect(def.startsWith("true|")).toBe(true);
      expect(def).toContain("search_path");
    }
  });

  it("khách và anon không đọc/ghi được payments, không gọi được mark_paid/switch_order_to_cod", async () => {
    const variant = await createVariant("quyen-khach", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const pendingId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await markPaidOk(orderId, newReference("quyen"), 1_000_000);

    for (const client of [customer.client, anon]) {
      const read = await client
        .from("payments")
        .select("id, reference, amount")
        .eq("order_id", orderId);
      expect(read.error).not.toBeNull();
      expect(read.data ?? []).toEqual([]);

      const inserted = await client.from("payments").insert({
        order_id: orderId,
        reference: newReference("hack"),
        amount: 1,
        paid_at: new Date().toISOString(),
      });
      expect(inserted.error).not.toBeNull();

      const updated = await client
        .from("payments")
        .update({ amount: 0 })
        .eq("order_id", orderId);
      expect(updated.error).not.toBeNull();

      const deleted = await client
        .from("payments")
        .delete()
        .eq("order_id", orderId);
      expect(deleted.error).not.toBeNull();

      const mark = await client.rpc("mark_paid", {
        p_order_id: pendingId,
        p_reference: newReference("hack"),
        p_amount: 1_000_000,
        p_paid_at: new Date().toISOString(),
      });
      expect(mark.error).not.toBeNull();
      expect(mark.data).toBeNull();

      const switched = await client.rpc("switch_order_to_cod", {
        p_order_id: pendingId,
      });
      expect(switched.error).not.toBeNull();
      expect(switched.data).toBeNull();
    }

    expect(await readPayments(orderId)).toHaveLength(1);
    expect(await readOrder(pendingId)).toMatchObject({
      status: "cho_thanh_toan",
      payment_method: "chuyen_khoan",
    });
  });
});

describe("mark_paid: nhận tiền chuyển khoản", () => {
  it("đúng tiền: da_xac_nhan, giữ hàng, ghi một payment và một event hệ thống", async () => {
    const variant = await createVariant("dung-tien", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await expectStock(variant, { stock: 8, reserved: 2 });
    const reference = newReference("dung");
    const paidAt = "2026-12-26T03:30:00.000Z";

    const result = await markPaidOk(orderId, reference, 2_000_000, paidAt);
    expect(result).toMatchObject({
      duplicate: false,
      order_id: orderId,
      from_status: "cho_thanh_toan",
      to_status: "da_xac_nhan",
      amount: 2_000_000,
    });
    expect(new Date(result.paid_at).toISOString()).toBe(paidAt);

    expect(await readOrder(orderId)).toMatchObject({
      status: "da_xac_nhan",
      payment_method: "chuyen_khoan",
      total: 2_000_000,
    });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(await readMovesForOrder(orderId)).toHaveLength(1);

    const payments = await readPayments(orderId);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      order_id: orderId,
      reference,
      amount: 2_000_000,
    });
    expect(new Date(payments[0].paid_at).toISOString()).toBe(paidAt);
    expect(Object.keys(payments[0]).sort()).toEqual([
      "amount",
      "created_at",
      "id",
      "order_id",
      "paid_at",
      "reference",
    ]);

    const events = await readEvents(orderId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      order_id: orderId,
      from_status: "cho_thanh_toan",
      to_status: "da_xac_nhan",
      note: "Đã nhận thanh toán chuyển khoản",
      created_by: null,
      is_system: true,
    });
  });

  it("gửi lại 3 lần và 5 lần cùng lúc chỉ ghi một payment, một event", async () => {
    const variant = await createVariant("gui-lai", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const reference = newReference("replay");

    const first = await markPaidOk(orderId, reference, 2_000_000);
    expect(first.duplicate).toBe(false);
    for (let i = 0; i < 3; i += 1) {
      const again = await markPaidOk(orderId, reference, 2_000_000);
      expect(again.duplicate).toBe(true);
      expect(again.from_status).toBe("da_xac_nhan");
      expect(again.to_status).toBe("da_xac_nhan");
    }
    expect(await readPayments(orderId)).toHaveLength(1);
    expect(await readEvents(orderId)).toHaveLength(1);
    await expectStock(variant, { stock: 8, reserved: 2 });

    const variantB = await createVariant("gui-lai-song-song", 10);
    const orderB = await createOrder("chuyen_khoan", [
      { variantId: variantB, quantity: 2 },
    ]);
    const referenceB = newReference("dong-thoi");
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        markPaid(orderB, referenceB, 2_000_000),
      ),
    );
    for (const result of results) {
      expect(result.error).toBeNull();
      expect(result.data).not.toBeNull();
    }
    expect(results.filter((result) => result.data!.duplicate === false)).toHaveLength(1);
    expect(results.filter((result) => result.data!.duplicate === true)).toHaveLength(4);
    expect(
      results.find((result) => result.data!.duplicate === false)!.data,
    ).toMatchObject({
      from_status: "cho_thanh_toan",
      to_status: "da_xac_nhan",
    });

    expect(await readPayments(orderB)).toHaveLength(1);
    expect((await readPayments(orderB))[0]).toMatchObject({
      reference: referenceB,
      amount: 2_000_000,
    });
    const eventsB = await readEvents(orderB);
    expect(eventsB).toHaveLength(1);
    expect(eventsB[0]).toMatchObject({ is_system: true, created_by: null });
    expect(await readOrder(orderB)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(variantB, { stock: 8, reserved: 2 });
  });

  it("reference đã có ở đơn khác thì không ghi, không đổi đơn", async () => {
    const variant = await createVariant("trung-reference", 10);
    const orderA = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const orderB = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const reference = newReference("trung");

    await markPaidOk(orderA, reference, 1_000_000);
    const duplicate = await markPaidOk(orderB, reference, 1_000_000);
    expect(duplicate).toMatchObject({
      duplicate: true,
      order_id: orderB,
      from_status: "cho_thanh_toan",
      to_status: "cho_thanh_toan",
    });

    expect(await readOrder(orderB)).toMatchObject({
      status: "cho_thanh_toan",
    });
    expect(await readEvents(orderB)).toHaveLength(0);
    const payments = await readPayments();
    expect(payments.filter((payment) => payment.reference === reference)).toHaveLength(1);
    expect(payments.filter((payment) => payment.order_id === orderB)).toHaveLength(0);
    await expectStock(variant, { stock: 8, reserved: 2 });
  });

  it("reference rỗng, số tiền âm hoặc đơn không tồn tại: báo lỗi, không ghi gì", async () => {
    const variant = await createVariant("du-lieu-sai", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);

    const empty = await markPaid(orderId, "   ", 1_000_000);
    expect(empty.error?.message).toContain("Mã giao dịch không hợp lệ");
    const negative = await markPaid(orderId, newReference("am"), -1);
    expect(negative.error?.message).toContain("Số tiền thanh toán không hợp lệ");
    const missing = await markPaid(randomUUID(), newReference("khong-co"), 1_000_000);
    expect(missing.error?.message).toContain("Không tìm thấy đơn hàng");

    expect(await readPayments(orderId)).toHaveLength(0);
    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
    });
    expect(await readEvents(orderId)).toHaveLength(0);
    await expectStock(variant, { stock: 9, reserved: 1 });
  });

  it("sai số tiền: can_xu_ly, vẫn giữ hàng; xác nhận lại giữ hàng, hủy trả hàng đúng tồn", async () => {
    const variant = await createVariant("sai-tien", 10);
    const orderConfirm = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const orderCancel = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);

    const wrong = await markPaidOk(
      orderConfirm,
      newReference("sai-1"),
      1_999_999,
    );
    expect(wrong).toMatchObject({
      duplicate: false,
      from_status: "cho_thanh_toan",
      to_status: "can_xu_ly",
      amount: 1_999_999,
    });
    expect(await readOrder(orderConfirm)).toMatchObject({ status: "can_xu_ly" });
    await expectStock(variant, { stock: 6, reserved: 4 });
    expect(await readMovesForOrder(orderConfirm)).toHaveLength(1);
    const wrongEvents = await readEvents(orderConfirm);
    expect(wrongEvents).toHaveLength(1);
    expect(wrongEvents[0]).toMatchObject({
      from_status: "cho_thanh_toan",
      to_status: "can_xu_ly",
      note: "Nhận chuyển khoản sai số tiền",
      created_by: null,
      is_system: true,
    });
    expect(await readPayments(orderConfirm)).toEqual([
      expect.objectContaining({
        reference: expect.any(String),
        amount: 1_999_999,
      }),
    ]);

    // can_xu_ly -> da_xac_nhan: hàng đang giữ sẵn nên không ghi thêm stock_moves.
    await changeOk(
      orderConfirm,
      "can_xu_ly",
      "da_xac_nhan",
      "Đã liên hệ khách xác nhận",
    );
    expect(await readOrder(orderConfirm)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(variant, { stock: 6, reserved: 4 });
    expect(await readMovesForOrder(orderConfirm)).toHaveLength(1);
    const confirmEvents = await readEvents(orderConfirm);
    expect(confirmEvents).toHaveLength(2);
    expect(confirmEvents[1]).toMatchObject({
      from_status: "can_xu_ly",
      to_status: "da_xac_nhan",
      created_by: staff.userId,
      is_system: false,
    });

    // can_xu_ly -> da_huy: trả hàng đang giữ về kho.
    await markPaidOk(orderCancel, newReference("sai-2"), 1_999_999);
    expect(await readOrder(orderCancel)).toMatchObject({ status: "can_xu_ly" });
    await changeOk(orderCancel, "can_xu_ly", "da_huy", "Khách hủy sau khi sai tiền");
    expect(await readOrder(orderCancel)).toMatchObject({ status: "da_huy" });
    await expectStock(variant, { stock: 8, reserved: 2 });
    const cancelMoves = await readMovesForOrder(orderCancel);
    expect(cancelMoves.filter((move) => move.reason === "huy_don")).toEqual([
      expect.objectContaining({ quantity: 2, reason: "huy_don" }),
    ]);
    expect(await readPayments(orderCancel)).toHaveLength(1);
  });

  it("quá hạn nhưng expire_orders chưa chạy: đúng tiền vẫn xác nhận, sai tiền can_xu_ly", async () => {
    const variant = await createVariant("qua-han-chua-quet", 10);
    const orderCorrect = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const orderWrong = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await setExpired(orderCorrect);
    await setExpired(orderWrong);

    const correct = await markPaidOk(orderCorrect, newReference("dung"), 2_000_000);
    expect(correct).toMatchObject({
      duplicate: false,
      from_status: "cho_thanh_toan",
      to_status: "da_xac_nhan",
    });
    const wrong = await markPaidOk(orderWrong, newReference("sai"), 999_999);
    expect(wrong).toMatchObject({
      duplicate: false,
      from_status: "cho_thanh_toan",
      to_status: "can_xu_ly",
    });

    expect(await readOrder(orderCorrect)).toMatchObject({ status: "da_xac_nhan" });
    expect(await readOrder(orderWrong)).toMatchObject({ status: "can_xu_ly" });
    await expectStock(variant, { stock: 7, reserved: 3 });
    expect(await readMovesForOrder(orderCorrect)).toHaveLength(1);
    expect(await readMovesForOrder(orderWrong)).toHaveLength(1);

    const expired = await expireOrders(1000);
    expect(expired.order_ids).not.toContain(orderCorrect);
    expect(expired.order_ids).not.toContain(orderWrong);
    await expectStock(variant, { stock: 7, reserved: 3 });
  });

  it("tới sau het_han: can_xu_ly, không tự giữ hàng; xác nhận lại giữ hàng, hủy không cộng tồn lần nữa", async () => {
    const variant = await createVariant("sau-het-han", 10);
    const orderConfirm = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const orderCancel = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await setExpired(orderConfirm);
    await setExpired(orderCancel);
    await expireOrders(1000);

    expect(await readOrder(orderConfirm)).toMatchObject({ status: "het_han" });
    expect(await readOrder(orderCancel)).toMatchObject({ status: "het_han" });
    await expectStock(variant, { stock: 10, reserved: 0 });
    expect(await readMovesForOrder(orderConfirm)).toHaveLength(2);
    expect(await readMovesForOrder(orderCancel)).toHaveLength(2);

    const lateConfirm = await markPaidOk(
      orderConfirm,
      newReference("muon-1"),
      2_000_000,
    );
    expect(lateConfirm).toMatchObject({
      duplicate: false,
      from_status: "het_han",
      to_status: "can_xu_ly",
    });
    const lateCancel = await markPaidOk(
      orderCancel,
      newReference("muon-2"),
      1_000_000,
    );
    expect(lateCancel).toMatchObject({
      duplicate: false,
      from_status: "het_han",
      to_status: "can_xu_ly",
    });
    expect(await readPayments(orderConfirm)).toHaveLength(1);
    expect(await readPayments(orderCancel)).toHaveLength(1);
    expect((await readEvents(orderConfirm))[0]).toMatchObject({
      from_status: "het_han",
      to_status: "can_xu_ly",
      note: "Nhận chuyển khoản sau khi đơn đã hết hạn hoặc đã hủy",
      created_by: null,
      is_system: true,
    });
    // Không tự giữ hàng lại: tồn vẫn 10/0 và không thêm stock_moves.
    await expectStock(variant, { stock: 10, reserved: 0 });
    expect(await readMovesForOrder(orderConfirm)).toHaveLength(2);

    // Xác nhận lại sau khi đã trả hàng về kho: giữ hàng lại, ghi dat_hang.
    await changeOk(
      orderConfirm,
      "can_xu_ly",
      "da_xac_nhan",
      "Khách chuyển khoản muộn, tiệm xác nhận đơn",
    );
    expect(await readOrder(orderConfirm)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(variant, { stock: 8, reserved: 2 });
    const movesConfirm = await readMovesForOrder(orderConfirm);
    expect(movesConfirm.at(-1)).toMatchObject({
      quantity: -2,
      reason: "dat_hang",
      created_by: staff.userId,
    });
    // Tổng stock_moves của riêng đơn này là -2 (đang giữ 2 món); tổng của biến thể = stock = 8.
    expect(movesConfirm.reduce((sum, move) => sum + move.quantity, 0)).toBe(-2);

    // Hủy sau khi đã trả hàng: không cộng tồn lần nữa.
    await changeOk(orderCancel, "can_xu_ly", "da_huy", "Khách hủy đơn muộn");
    expect(await readOrder(orderCancel)).toMatchObject({ status: "da_huy" });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(await readMovesForOrder(orderCancel)).toHaveLength(2);
    expect(await readPayments(orderCancel)).toHaveLength(1);
  });

  it("tới sau het_han nhưng kho không đủ hàng: xác nhận lại bị từ chối, giữ nguyên can_xu_ly", async () => {
    const variant = await createVariant("thieu-ton", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await setExpired(orderId);
    await expireOrders(1000);
    await markPaidOk(orderId, newReference("muon-thieu"), 2_000_000);
    expect(await readOrder(orderId)).toMatchObject({ status: "can_xu_ly" });
    await expectStock(variant, { stock: 10, reserved: 0 });

    // Đơn COD khác giữ 9 món, chỉ còn 1 trong kho.
    const blocking = await createOrder("cod", [
      { variantId: variant, quantity: 9 },
    ]);
    await expectStock(variant, { stock: 1, reserved: 9 });

    const rejected = await changeOrder(
      orderId,
      "can_xu_ly",
      "da_xac_nhan",
      "Thử xác nhận lại",
    );
    expect(rejected.error?.message).toContain(
      "Không đủ tồn kho để giữ hàng lại cho đơn",
    );
    expect(await readOrder(orderId)).toMatchObject({ status: "can_xu_ly" });
    await expectStock(variant, { stock: 1, reserved: 9 });
    expect(await readMovesForOrder(orderId)).toHaveLength(2);
    expect(await readPayments(orderId)).toHaveLength(1);
    expect(await readOrder(blocking)).toMatchObject({ status: "da_xac_nhan" });
  });

  it("tới sau da_huy: can_xu_ly, không tự giữ hàng", async () => {
    const variant = await createVariant("sau-da-huy", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await changeOk(orderId, "cho_thanh_toan", "da_huy", "Khách đổi ý");
    expect(await readOrder(orderId)).toMatchObject({ status: "da_huy" });
    await expectStock(variant, { stock: 10, reserved: 0 });
    const movesBefore = await readMovesForOrder(orderId);

    const late = await markPaidOk(orderId, newReference("sau-huy"), 2_000_000);
    expect(late).toMatchObject({
      duplicate: false,
      from_status: "da_huy",
      to_status: "can_xu_ly",
    });
    expect(await readOrder(orderId)).toMatchObject({ status: "can_xu_ly" });
    await expectStock(variant, { stock: 10, reserved: 0 });
    expect(await readMovesForOrder(orderId)).toEqual(movesBefore);
    expect(await readPayments(orderId)).toHaveLength(1);

    // Đã trả hàng về kho nên hủy tiếp không cộng tồn thêm lần nữa.
    await changeOk(orderId, "can_xu_ly", "da_huy", "Hủy sau khi nhận tiền muộn");
    await expectStock(variant, { stock: 10, reserved: 0 });
    expect(await readMovesForOrder(orderId)).toEqual(movesBefore);
  });

  it("đơn COD và trạng thái khác chỉ ghi payment, không đổi trạng thái, tồn hay thêm event", async () => {
    async function expectPaymentOnly(
      orderId: string,
      variantId: string,
      expectedStock: { stock: number; reserved: number },
      amount: number,
    ) {
      const beforeOrder = await readOrder(orderId);
      const beforeEvents = await readEvents(orderId);
      const beforePayments = await readPayments(orderId);
      const beforeMoves = await readMovesForOrder(orderId);
      const reference = newReference("chi-ghi");

      const result = await markPaidOk(orderId, reference, amount);
      expect(result).toMatchObject({
        duplicate: false,
        order_id: orderId,
        from_status: beforeOrder.status,
        to_status: beforeOrder.status,
        amount,
      });
      expect(await readOrder(orderId)).toMatchObject({
        status: beforeOrder.status,
        payment_method: beforeOrder.payment_method,
        total: beforeOrder.total,
      });
      await expectStock(variantId, expectedStock);
      expect(await readMovesForOrder(orderId)).toEqual(beforeMoves);
      expect(await readEvents(orderId)).toEqual(beforeEvents);
      const afterPayments = await readPayments(orderId);
      expect(afterPayments).toHaveLength(beforePayments.length + 1);
      expect(afterPayments.at(-1)).toMatchObject({
        order_id: orderId,
        reference,
        amount,
      });
    }

    const variant = await createVariant("chi-ghi-tien", 20);

    // Đơn COD mới tạo: da_xac_nhan, nhận tiền không đổi gì.
    const codOrder = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    await expectPaymentOnly(codOrder, variant, { stock: 19, reserved: 1 }, 1_000_000);

    // Đơn chuyển khoản đã xác nhận, giao dịch thứ hai khác mã.
    const paidOrder = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await markPaidOk(paidOrder, newReference("lan-1"), 1_000_000);
    expect(await readOrder(paidOrder)).toMatchObject({ status: "da_xac_nhan" });
    await expectPaymentOnly(
      paidOrder,
      variant,
      { stock: 18, reserved: 2 },
      1_000_000,
    );
    const paidPayments = await readPayments(paidOrder);
    expect(paidPayments).toHaveLength(2);
    expect(new Set(paidPayments.map((payment) => payment.reference)).size).toBe(2);
    expect(paidPayments.reduce((sum, payment) => sum + payment.amount, 0)).toBe(2_000_000);
    expect(await readEvents(paidOrder)).toHaveLength(1);

    // dang_dong_goi.
    const packingOrder = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    await changeOk(packingOrder, "da_xac_nhan", "dang_dong_goi", null);
    await expectPaymentOnly(
      packingOrder,
      variant,
      { stock: 17, reserved: 3 },
      1_000_000,
    );

    // dang_giao: hàng đã rời kho (reserved giảm), nhận thêm tiền không đổi tồn.
    const shippingOrder = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    await changeOk(shippingOrder, "da_xac_nhan", "dang_dong_goi", null);
    await changeOk(shippingOrder, "dang_dong_goi", "dang_giao", null);
    await expectPaymentOnly(
      shippingOrder,
      variant,
      { stock: 16, reserved: 3 },
      1_000_000,
    );

    // hoan_tat.
    const doneOrder = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    await changeOk(doneOrder, "da_xac_nhan", "dang_dong_goi", null);
    await changeOk(doneOrder, "dang_dong_goi", "dang_giao", null);
    await changeOk(doneOrder, "dang_giao", "hoan_tat", "Khách đã nhận hàng");
    await expectPaymentOnly(
      doneOrder,
      variant,
      { stock: 15, reserved: 3 },
      1_000_000,
    );

    // can_xu_ly (do đã nhận một giao dịch sai tiền trước đó).
    const manualOrder = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await markPaidOk(manualOrder, newReference("sai"), 999_999);
    expect(await readOrder(manualOrder)).toMatchObject({ status: "can_xu_ly" });
    await expectPaymentOnly(
      manualOrder,
      variant,
      { stock: 14, reserved: 4 },
      1_000_000,
    );
    expect(await readOrder(manualOrder)).toMatchObject({ status: "can_xu_ly" });
    expect(await readEvents(manualOrder)).toHaveLength(1);
  });

  it("mark_paid và expire_orders chạy song song nhiều vòng: tồn kho luôn khớp, không ghi trùng", async () => {
    for (let round = 0; round < 12; round += 1) {
      const variant = await createVariant(`dua-${round}`, 10);
      const orderId = await createOrder("chuyen_khoan", [
        { variantId: variant, quantity: 2 },
      ]);
      await setExpired(orderId);
      const reference = newReference(`dua-${round}`);

      const [paid, expired] = await Promise.all([
        markPaid(orderId, reference, 2_000_000),
        expireOrders(1000),
      ]);
      expect(paid.error, `vòng ${round}`).toBeNull();
      expect(paid.data, `vòng ${round}`).not.toBeNull();

      const finalOrder = await readOrder(orderId);
      const payments = await readPayments(orderId);
      expect(payments, `vòng ${round}`).toHaveLength(1);
      expect(payments[0]).toMatchObject({
        order_id: orderId,
        reference,
        amount: 2_000_000,
      });
      const events = await readEvents(orderId);
      expect(events, `vòng ${round}`).toHaveLength(1);
      expect(events[0]).toMatchObject({ is_system: true, created_by: null });

      if (finalOrder.status === "da_xac_nhan") {
        expect(paid.data, `vòng ${round}`).toMatchObject({
          duplicate: false,
          from_status: "cho_thanh_toan",
          to_status: "da_xac_nhan",
        });
        expect(expired.order_ids, `vòng ${round}`).not.toContain(orderId);
        await expectStock(variant, { stock: 8, reserved: 2 });
        expect(
          (await readMovesForOrder(orderId)).filter(
            (move) => move.reason === "het_han",
          ),
        ).toHaveLength(0);
      } else {
        expect(finalOrder.status, `vòng ${round}`).toBe("can_xu_ly");
        expect(paid.data, `vòng ${round}`).toMatchObject({
          duplicate: false,
          from_status: "het_han",
          to_status: "can_xu_ly",
        });
        expect(expired.order_ids, `vòng ${round}`).toContain(orderId);
        await expectStock(variant, { stock: 10, reserved: 0 });
        const expiredMoves = (await readMovesForOrder(orderId)).filter(
          (move) => move.reason === "het_han",
        );
        expect(expiredMoves, `vòng ${round}`).toHaveLength(1);
        expect(expiredMoves[0]).toMatchObject({
          variant_id: variant,
          order_id: orderId,
          quantity: 2,
          reason: "het_han",
        });
      }

      const moves = await readVariantMoves(variant);
      expect(
        moves.reduce((sum, move) => sum + move.quantity, 0),
        `vòng ${round}`,
      ).toBe(finalOrder.status === "da_xac_nhan" ? 8 : 10);
    }
  });
});

describe("switch_order_to_cod: khách đổi sang trả tiền khi nhận hàng", () => {
  it("nút đổi sang COD trên web: trả link để hủy mã QR, bấm lần hai hoặc mã lạ thì từ chối", async () => {
    const variant = await createVariant("doi-cod-web", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const saved = await serviceClient
      .from("orders")
      .update({ payment_link_id: "pl-doi-cod-web" })
      .eq("id", orderId);
    expect(saved.error).toBeNull();

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await switchOrderToCod(orderId)).toEqual({
      ok: true,
      paymentLinkId: "pl-doi-cod-web",
    });
    expect(await switchOrderToCod(orderId)).toEqual({ ok: false });
    expect(await switchOrderToCod("khong-phai-ma")).toEqual({ ok: false });
    log.mockRestore();
    expect(await readOrder(orderId)).toMatchObject({
      payment_method: "cod",
      status: "da_xac_nhan",
    });
    await expectStock(variant, { stock: 9, reserved: 1 });
  });

  it("đơn chuyển khoản đang chờ, còn hạn: cod/da_xac_nhan, bỏ expires_at, giữ hàng, event hệ thống", async () => {
    const variant = await createVariant("doi-cod", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const before = await readOrder(orderId);
    expect(before).toMatchObject({
      payment_method: "chuyen_khoan",
      status: "cho_thanh_toan",
    });
    expect(before.expires_at).not.toBeNull();
    await expectStock(variant, { stock: 8, reserved: 2 });
    const movesBefore = await readMovesForOrder(orderId);

    const { data, error } = await switchToCod(orderId);
    expect(error).toBeNull();
    expect(data).toMatchObject({
      order_id: orderId,
      from_status: "cho_thanh_toan",
      to_status: "da_xac_nhan",
      payment_method: "cod",
    });
    expect(Number.isNaN(new Date(data!.created_at).getTime())).toBe(false);

    expect(await readOrder(orderId)).toMatchObject({
      payment_method: "cod",
      status: "da_xac_nhan",
      expires_at: null,
    });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(await readMovesForOrder(orderId)).toEqual(movesBefore);

    const events = await readEvents(orderId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      order_id: orderId,
      from_status: "cho_thanh_toan",
      to_status: "da_xac_nhan",
      note: "Chuyển sang thanh toán khi nhận hàng (COD)",
      created_by: null,
      is_system: true,
    });

    // Đơn đã thành COD: tiền chuyển khoản tới chỉ ghi nhận, không đổi trạng thái.
    const payment = await markPaidOk(orderId, newReference("cod-sau"), 2_000_000);
    expect(payment).toMatchObject({
      duplicate: false,
      from_status: "da_xac_nhan",
      to_status: "da_xac_nhan",
    });
    expect(await readOrder(orderId)).toMatchObject({
      payment_method: "cod",
      status: "da_xac_nhan",
    });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(await readEvents(orderId)).toHaveLength(1);
    expect(await readPayments(orderId)).toHaveLength(1);
  });

  it("từ chối quá hạn, expires_at null, sai trạng thái, đơn COD, đơn không tồn tại", async () => {
    const variant = await createVariant("tu-choi-cod", 10);

    const expiredByTime = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await setExpired(expiredByTime);
    const expired = await switchToCod(expiredByTime);
    expect(expired.error?.message).toContain("Đơn đã quá hạn giữ hàng");
    expect(expired.data).toBeNull();
    expect(await readOrder(expiredByTime)).toMatchObject({
      payment_method: "chuyen_khoan",
      status: "cho_thanh_toan",
    });

    const noExpiry = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await updateOrder(noExpiry, { expires_at: null });
    const noExpiryResult = await switchToCod(noExpiry);
    expect(noExpiryResult.error?.message).toContain(
      "Đơn đã quá hạn giữ hàng",
    );
    expect(await readOrder(noExpiry)).toMatchObject({
      payment_method: "chuyen_khoan",
      status: "cho_thanh_toan",
      expires_at: null,
    });

    const rejectedStatus = await switchToCod(await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]));
    expect(rejectedStatus.error?.message).toContain(
      "Chỉ đổi sang COD được cho đơn chuyển khoản đang chờ thanh toán",
    );

    const paidOrder = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await markPaidOk(paidOrder, newReference("da-tra"), 1_000_000);
    const paid = await switchToCod(paidOrder);
    expect(paid.error?.message).toContain(
      "Chỉ đổi sang COD được cho đơn chuyển khoản đang chờ thanh toán",
    );
    expect(await readOrder(paidOrder)).toMatchObject({
      payment_method: "chuyen_khoan",
      status: "da_xac_nhan",
    });

    const cancelled = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await changeOk(cancelled, "cho_thanh_toan", "da_huy", "Khách hủy");
    const cancelResult = await switchToCod(cancelled);
    expect(cancelResult.error?.message).toContain(
      "Chỉ đổi sang COD được cho đơn chuyển khoản đang chờ thanh toán",
    );

    const manual = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await markPaidOk(manual, newReference("sai"), 999_999);
    const manualResult = await switchToCod(manual);
    expect(manualResult.error?.message).toContain(
      "Chỉ đổi sang COD được cho đơn chuyển khoản đang chờ thanh toán",
    );

    const missing = await switchToCod(randomUUID());
    expect(missing.error?.message).toContain("Không tìm thấy đơn hàng");
    expect(missing.data).toBeNull();

    for (const orderId of [expiredByTime, noExpiry, paidOrder, cancelled, manual]) {
      expect(await readEvents(orderId)).toHaveLength(
        orderId === paidOrder || orderId === cancelled || orderId === manual
          ? 1
          : 0,
      );
    }
  });
});

describe("webhook payOS với database thật", () => {
  it("chữ ký đúng, đủ tiền: ghi một payment giờ UTC, xác nhận đơn; gửi lại 3 lần vẫn một", async () => {
    const variant = await createVariant("webhook-dung", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const order = await readOrder(orderId);
    const reference = newReference("webhook-dung");
    const payload = signedWebhookPayload(order, { reference });

    const first = await callWebhook(payload);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, duplicate: false });

    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(variant, { stock: 8, reserved: 2 });
    const payments = await readPayments(orderId);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      order_id: orderId,
      reference,
      amount: 2_000_000,
    });
    // 10:30 giờ Việt Nam ngày 26/12 là 03:30 UTC.
    expect(new Date(payments[0].paid_at).toISOString()).toBe(
      "2026-12-26T03:30:00.000Z",
    );
    const events = await readEvents(orderId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      from_status: "cho_thanh_toan",
      to_status: "da_xac_nhan",
      is_system: true,
      created_by: null,
    });

    for (let i = 0; i < 3; i += 1) {
      const replay = await callWebhook(payload);
      expect(replay.status).toBe(200);
      expect(await replay.json()).toEqual({ ok: true, duplicate: true });
    }
    expect(await readPayments(orderId)).toHaveLength(1);
    expect(await readEvents(orderId)).toHaveLength(1);
    await expectStock(variant, { stock: 8, reserved: 2 });
  });

  it("sửa số tiền sau khi ký hoặc sai chữ ký: 401, không ghi gì, không đổi đơn", async () => {
    const variant = await createVariant("webhook-sai-chu-ky", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const order = await readOrder(orderId);
    const valid = signedWebhookPayload(order);

    const tampered = {
      ...valid,
      data: { ...valid.data, amount: valid.data.amount + 1 },
    };
    const wrongKey = {
      ...valid,
      signature: signPayosWebhookData(valid.data, "khóa-sai"),
    };
    const noSignature: Record<string, unknown> = { ...valid };
    delete noSignature.signature;

    for (const payload of [tampered, wrongKey, noSignature]) {
      const response = await callWebhook(payload);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        ok: false,
        error: "invalid_signature",
      });
    }

    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
      total: 2_000_000,
    });
    expect(await readPayments(orderId)).toHaveLength(0);
    expect(await readEvents(orderId)).toHaveLength(0);
    await expectStock(variant, { stock: 8, reserved: 2 });
  });

  it("chữ ký đúng nhưng sai số tiền: can_xu_ly và ghi payment; gửi lại không ghi thêm", async () => {
    const variant = await createVariant("webhook-sai-tien", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const order = await readOrder(orderId);
    const reference = newReference("webhook-sai-tien");
    const payload = signedWebhookPayload(order, {
      reference,
      amount: 1_500_000,
    });

    const first = await callWebhook(payload);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, duplicate: false });

    expect(await readOrder(orderId)).toMatchObject({ status: "can_xu_ly" });
    await expectStock(variant, { stock: 8, reserved: 2 });
    const payments = await readPayments(orderId);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ reference, amount: 1_500_000 });
    const events = await readEvents(orderId);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      from_status: "cho_thanh_toan",
      to_status: "can_xu_ly",
      note: "Nhận chuyển khoản sai số tiền",
      is_system: true,
    });

    const replay = await callWebhook(payload);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ ok: true, duplicate: true });
    expect(await readPayments(orderId)).toHaveLength(1);
    expect(await readEvents(orderId)).toHaveLength(1);
  });

  it("data.code khác 00 và mã đơn mẫu payOS 123: bỏ qua, không ghi", async () => {
    const variant = await createVariant("webhook-bo-qua", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const order = await readOrder(orderId);

    const failedTransaction = signedWebhookPayload(order, { code: "02" });
    const failedResponse = await callWebhook(failedTransaction);
    expect(failedResponse.status).toBe(200);
    expect(await failedResponse.json()).toEqual({ ok: true, ignored: true });

    // Dữ liệu mẫu đúng tài liệu payOS: chữ ký đúng nhưng mã đơn 123 không có.
    const sample = samplePayosWebhook();
    expect(sample.signature).toBe(SAMPLE_SIGNATURE);
    const sampleResponse = await callWebhook(sample);
    expect(sampleResponse.status).toBe(200);
    expect(await sampleResponse.json()).toEqual({ ok: true, ignored: true });

    const unknownOrder = signedWebhookPayload({ payment_code: 999_999_999, total: 1000 });
    const unknownResponse = await callWebhook(unknownOrder);
    expect(unknownResponse.status).toBe(200);
    expect(await unknownResponse.json()).toEqual({ ok: true, ignored: true });

    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
    });
    expect(await readPayments(orderId)).toHaveLength(0);
    expect(await readEvents(orderId)).toHaveLength(0);
    await expectStock(variant, { stock: 9, reserved: 1 });
  });

  it("trường mới payOS thêm vào data vẫn được chấp nhận vì kiểm chữ ký trên data gốc", async () => {
    const variant = await createVariant("webhook-truong-moi", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const order = await readOrder(orderId);
    const reference = newReference("truong-moi");
    const payload = signedWebhookPayload(order, {
      reference,
      newPayosField: "giá trị mới",
      nestedPayosField: { a: 1, b: "hai" },
    });

    const response = await callWebhook(payload);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, duplicate: false });
    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
    const payments = await readPayments(orderId);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ reference, amount: 1_000_000 });
  });

  it("thiếu khóa: 503; database lỗi: 500 để payOS gửi lại, hết lỗi thì ghi nhận", async () => {
    const variant = await createVariant("webhook-loi", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    const order = await readOrder(orderId);
    const reference = newReference("loi");
    const payload = signedWebhookPayload(order, { reference });

    delete process.env.PAYOS_CHECKSUM_KEY;
    try {
      const notConfigured = await callWebhook(payload);
      expect(notConfigured.status).toBe(503);
      expect(await notConfigured.json()).toEqual({
        ok: false,
        error: "not_configured",
      });
    } finally {
      process.env.PAYOS_CHECKSUM_KEY = CHECKSUM_KEY;
    }

    serviceOverride = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: null,
              error: { message: "database lỗi" },
            }),
          }),
        }),
      }),
      rpc: vi.fn(),
    };
    try {
      const findError = await callWebhook(payload);
      expect(findError.status).toBe(500);
      expect(await findError.json()).toEqual({
        ok: false,
        error: "server_error",
      });
    } finally {
      serviceOverride = null;
    }

    serviceOverride = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: orderId }, error: null }),
          }),
        }),
      }),
      rpc: async () => ({ data: null, error: { message: "database lỗi" } }),
    };
    try {
      const rpcError = await callWebhook(payload);
      expect(rpcError.status).toBe(500);
      expect(await rpcError.json()).toEqual({
        ok: false,
        error: "server_error",
      });
    } finally {
      serviceOverride = null;
    }

    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
    });
    expect(await readPayments(orderId)).toHaveLength(0);

    const retried = await callWebhook(payload);
    expect(retried.status).toBe(200);
    expect(await retried.json()).toEqual({ ok: true, duplicate: false });
    expect(await readPayments(orderId)).toHaveLength(1);
    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
  });
});

describe("getOrCreatePaymentLink: tạo và dùng lại link payOS", () => {
  it("tạo link lần đầu: POST đúng dữ liệu, chữ ký và lưu 3 cột; gọi lại dùng link cũ không gọi payOS", async () => {
    const variant = await createVariant("link-tao", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const order = await readOrder(orderId);
    const paymentLinkId = `pl-${order.payment_code}`;
    const checkoutUrl = `https://pay.payos.vn/web/${paymentLinkId}`;
    const qrCode = `qr-${order.payment_code}`;

    let receivedBody: Record<string, unknown> | null = null;
    const fetchMock = installFetch(async (_url, init) => {
      receivedBody = JSON.parse(String(init?.body));
      return payosLinkResponse({ paymentLinkId, checkoutUrl, qrCode });
    });

    const result = await getOrCreatePaymentLink(orderId);
    const expectedInput = {
      amount: 2_000_000,
      cancelUrl: `${SITE_URL}/thanh-toan/${orderId}`,
      description: `BS${order.payment_code}`,
      orderCode: order.payment_code,
      returnUrl: `${SITE_URL}/thanh-toan/${orderId}`,
      expiredAt: Math.floor(Date.parse(order.expires_at!) / 1000),
    };

    expect(result).toEqual({
      ok: true,
      link: {
        orderId,
        orderCode: order.code,
        paymentCode: order.payment_code,
        amount: 2_000_000,
        description: `BS${order.payment_code}`,
        paymentLinkId,
        checkoutUrl,
        qrCode,
        expiresAt: new Date(order.expires_at!).toISOString(),
        reused: false,
      },
    });
    expect(String(expectedInput.description).length).toBeLessThanOrEqual(9);

    const calls = payosCalls(fetchMock);
    expect(calls).toHaveLength(1);
    const [url, init] = calls[0] as [string, RequestInit];
    expect(url).toBe(`${PAYOS_API_BASE_URL}/v2/payment-requests`);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "content-type": "application/json",
      "x-client-id": PAYOS_CLIENT_ID,
      "x-api-key": PAYOS_API_KEY,
    });
    expect(receivedBody).toEqual({
      ...expectedInput,
      signature: signPaymentLinkInput(expectedInput, CHECKSUM_KEY),
    });

    const saved = await readOrder(orderId);
    expect(saved).toMatchObject({
      status: "cho_thanh_toan",
      payment_link_id: paymentLinkId,
      checkout_url: checkoutUrl,
      qr_code: qrCode,
    });
    await expectStock(variant, { stock: 8, reserved: 2 });

    const again = await getOrCreatePaymentLink(orderId);
    expect(again).toEqual({
      ok: true,
      link: { ...(result as { ok: true; link: object }).link, reused: true },
    });
    expect(payosCalls(fetchMock)).toHaveLength(1);
  });

  it("hai yêu cầu cùng lúc cho một đơn chỉ gọi payOS một lần, cùng một link", async () => {
    const variant = await createVariant("link-dong-thoi", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    let payosCallCount = 0;
    const fetchMock = installFetch(async () => {
      payosCallCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 40));
      return payosLinkResponse({
        paymentLinkId: "pl-dong-thoi",
        checkoutUrl: "https://pay.payos.vn/web/pl-dong-thoi",
        qrCode: "qr-dong-thoi",
      });
    });

    const [first, second] = await Promise.all([
      getOrCreatePaymentLink(orderId),
      getOrCreatePaymentLink(orderId),
    ]);
    expect(payosCallCount).toBe(1);
    expect(payosCalls(fetchMock)).toHaveLength(1);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.link).toEqual(second.link);
    expect(first.link).toMatchObject({
      paymentLinkId: "pl-dong-thoi",
      checkoutUrl: "https://pay.payos.vn/web/pl-dong-thoi",
      qrCode: "qr-dong-thoi",
      reused: false,
    });

    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
      payment_link_id: "pl-dong-thoi",
      checkout_url: "https://pay.payos.vn/web/pl-dong-thoi",
      qr_code: "qr-dong-thoi",
    });

    const third = await getOrCreatePaymentLink(orderId);
    expect(third.ok).toBe(true);
    if (third.ok) {
      expect(third.link).toMatchObject({
        paymentLinkId: "pl-dong-thoi",
        reused: true,
      });
    }
    expect(payosCallCount).toBe(1);
  });

  it("server khác vừa tạo link, payOS báo mã đơn đã tồn tại: dùng link đã lưu", async () => {
    const variant = await createVariant("link-server-khac", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    installFetch(async () => {
      const { error } = await serviceClient
        .from("orders")
        .update({
          payment_link_id: "pl-server-khac",
          checkout_url: "https://pay.payos.vn/web/pl-server-khac",
          qr_code: "qr-server-khac",
        })
        .eq("id", orderId);
      expect(error).toBeNull();
      return Response.json({
        code: "231",
        desc: "Đơn thanh toán đã tồn tại",
        data: null,
      });
    });

    expect(await getOrCreatePaymentLink(orderId)).toMatchObject({
      ok: true,
      link: { paymentLinkId: "pl-server-khac", reused: true },
    });
  });

  it("payOS lỗi, phản hồi sai, mất kết nối hoặc timeout: lỗi rõ ràng, đơn vẫn chờ thanh toán, thử lại được", async () => {
    const variant = await createVariant("link-loi", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    type Mode =
      | "payos_error"
      | "invalid_response"
      | "network"
      | "timeout"
      | "success";
    let mode: Mode = "payos_error";
    const fetchMock = installFetch(async () => {
      if (mode === "payos_error") {
        return jsonResponse({
          code: "01",
          desc: "Sai số tiền",
          success: false,
          data: null,
        });
      }
      if (mode === "invalid_response") {
        return jsonResponse({
          code: "00",
          desc: "success",
          success: true,
          data: { paymentLinkId: "pl-thieu", qrCode: "" },
        });
      }
      if (mode === "network") {
        throw new TypeError("fetch failed");
      }
      if (mode === "timeout") {
        throw new DOMException(
          "The operation was aborted due to timeout",
          "TimeoutError",
        );
      }
      return payosLinkResponse({
        paymentLinkId: "pl-thu-lai",
        checkoutUrl: "https://pay.payos.vn/web/pl-thu-lai",
        qrCode: "qr-thu-lai",
      });
    });

    const failures: {
      mode: Mode;
      expected: { ok: false; code: string; error: string };
    }[] = [
      {
        mode: "payos_error",
        expected: {
          ok: false,
          code: "payos_error",
          error: PAYOS_RESPONSE_ERROR_MESSAGE,
        },
      },
      {
        mode: "invalid_response",
        expected: {
          ok: false,
          code: "invalid_response",
          error: PAYOS_INVALID_RESPONSE_MESSAGE,
        },
      },
      {
        mode: "network",
        expected: {
          ok: false,
          code: "network",
          error: PAYOS_CONNECTION_ERROR_MESSAGE,
        },
      },
      {
        mode: "timeout",
        expected: {
          ok: false,
          code: "timeout",
          error: PAYOS_TIMEOUT_MESSAGE,
        },
      },
    ];

    for (const failure of failures) {
      mode = failure.mode;
      expect(await getOrCreatePaymentLink(orderId), failure.mode).toEqual(
        failure.expected,
      );
      expect(await readOrder(orderId)).toMatchObject({
        status: "cho_thanh_toan",
        payment_link_id: null,
        checkout_url: null,
        qr_code: null,
      });
      expect(await readPayments(orderId)).toHaveLength(0);
      await expectStock(variant, { stock: 8, reserved: 2 });
    }

    mode = "success";
    const retried = await getOrCreatePaymentLink(orderId);
    expect(retried.ok).toBe(true);
    if (retried.ok) {
      expect(retried.link).toMatchObject({
        paymentLinkId: "pl-thu-lai",
        checkoutUrl: "https://pay.payos.vn/web/pl-thu-lai",
        qrCode: "qr-thu-lai",
        reused: false,
      });
    }
    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
      payment_link_id: "pl-thu-lai",
      checkout_url: "https://pay.payos.vn/web/pl-thu-lai",
      qr_code: "qr-thu-lai",
    });
    expect(payosCalls(fetchMock).length).toBe(failures.length + 1);
  });

  it("từ chối đơn COD, đã xác nhận, quá hạn, không tồn tại, mã sai, mô tả quá dài, thiếu khóa: không gọi payOS", async () => {
    const variant = await createVariant("link-tu-choi", 10);
    let payosAttempts = 0;
    installFetch(async () => {
      payosAttempts += 1;
      return payosLinkResponse();
    });

    expect(await getOrCreatePaymentLink("khong-phai-uuid")).toEqual({
      ok: false,
      code: "invalid_order",
      error: PAYOS_ORDER_INVALID_MESSAGE,
    });
    expect(await getOrCreatePaymentLink(randomUUID())).toEqual({
      ok: false,
      code: "not_found",
      error: PAYOS_ORDER_NOT_FOUND_MESSAGE,
    });

    const codOrder = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    expect(await getOrCreatePaymentLink(codOrder)).toEqual({
      ok: false,
      code: "not_payable",
      error: PAYOS_ORDER_NOT_PAYABLE_MESSAGE,
    });
    expect(await readOrder(codOrder)).toMatchObject({
      payment_link_id: null,
      checkout_url: null,
      qr_code: null,
    });

    const paidOrder = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await markPaidOk(paidOrder, newReference("link-da-tra"), 1_000_000);
    expect(await getOrCreatePaymentLink(paidOrder)).toEqual({
      ok: false,
      code: "not_payable",
      error: PAYOS_ORDER_NOT_PAYABLE_MESSAGE,
    });
    expect(await readOrder(paidOrder)).toMatchObject({
      status: "da_xac_nhan",
      payment_link_id: null,
    });

    const expiredOrder = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await setExpired(expiredOrder);
    expect(await getOrCreatePaymentLink(expiredOrder)).toEqual({
      ok: false,
      code: "expired",
      error: PAYOS_ORDER_EXPIRED_MESSAGE,
    });
    expect(await readOrder(expiredOrder)).toMatchObject({
      status: "cho_thanh_toan",
      payment_link_id: null,
    });

    const longDescriptionOrder = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    await updateOrder(longDescriptionOrder, { payment_code: 10_000_000 });
    expect(await getOrCreatePaymentLink(longDescriptionOrder)).toEqual({
      ok: false,
      code: "description_too_long",
      error: PAYOS_DESCRIPTION_TOO_LONG_MESSAGE,
    });
    expect(await readOrder(longDescriptionOrder)).toMatchObject({
      status: "cho_thanh_toan",
      payment_code: 10_000_000,
      payment_link_id: null,
    });

    const missingKeyOrder = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    delete process.env.PAYOS_CHECKSUM_KEY;
    try {
      expect(await getOrCreatePaymentLink(missingKeyOrder)).toEqual({
        ok: false,
        code: "not_configured",
        error: PAYOS_NOT_CONFIGURED_MESSAGE,
      });
    } finally {
      process.env.PAYOS_CHECKSUM_KEY = CHECKSUM_KEY;
    }
    expect(await readOrder(missingKeyOrder)).toMatchObject({
      status: "cho_thanh_toan",
      payment_link_id: null,
      checkout_url: null,
      qr_code: null,
    });

    expect(payosAttempts).toBe(0);
  });
});

describe("quản trị đơn: mục Thanh toán và người làm hệ thống", () => {
  it("getAdminOrderDetail trả các lần nhận tiền, tổng và cảnh báo; event hệ thống hiện Hệ thống", async () => {
    const variant = await createVariant("admin-thanh-toan", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    const firstPaidAt = "2026-12-26T03:00:00.000Z";
    const secondPaidAt = "2026-12-26T04:00:00.000Z";

    // Lần 1 sai tiền -> can_xu_ly; lần 2 khác mã, chỉ ghi payment.
    await markPaidOk(orderId, "REF-ADMIN-1", 1_000_000, firstPaidAt);
    await markPaidOk(orderId, "REF-ADMIN-2", 2_000_000, secondPaidAt);
    await changeOk(
      orderId,
      "can_xu_ly",
      "da_xac_nhan",
      "Đã liên hệ khách xác nhận",
    );

    const detail = await getAdminOrderDetail(
      staff.client,
      () => serviceClient,
      orderId,
    );
    expect(detail.ok).toBe(true);
    if (!detail.ok) return;

    expect(detail.order.payments).toHaveLength(2);
    expect(
      detail.order.payments.map((payment) => ({
        reference: payment.reference,
        amount: payment.amount,
        paidAt: new Date(payment.paidAt).toISOString(),
      })),
    ).toEqual([
      { reference: "REF-ADMIN-1", amount: 1_000_000, paidAt: firstPaidAt },
      { reference: "REF-ADMIN-2", amount: 2_000_000, paidAt: secondPaidAt },
    ]);
    expect(detail.order.paymentSummary).toEqual({
      received: 3_000_000,
      total: 2_000_000,
      shortfall: 0,
      overpaid: 1_000_000,
      count: 2,
      warnings: ["over", "multiple"],
    });

    expect(detail.order.events).toHaveLength(2);
    const systemEvent = detail.order.events.find(
      (event) => event.note === "Nhận chuyển khoản sai số tiền",
    );
    const staffEvent = detail.order.events.find(
      (event) => event.note === "Đã liên hệ khách xác nhận",
    );
    expect(systemEvent).toMatchObject({
      actorName: ACTOR_SYSTEM_LABEL,
      createdAt: expect.any(String),
    });
    expect(systemEvent?.actorName).not.toBe(ACTOR_MISSING_LABEL);
    expect(staffEvent).toMatchObject({ actorName: "Nhân viên T31" });

    // Không lưu tên hay số tài khoản người chuyển: payment chỉ có các trường sổ tiền.
    expect(Object.keys(detail.order.payments[0]!).sort()).toEqual([
      "amount",
      "createdAt",
      "id",
      "paidAt",
      "reference",
    ]);
  });

  it("trang chi tiết hiện mục Thanh toán kèm mã giao dịch, tổng, cảnh báo thừa/nhiều lần; đơn COD không có mục này", async () => {
    const variant = await createVariant("admin-render", 10);
    const orderId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await markPaidOk(
      orderId,
      "REF-RENDER-1",
      1_000_000,
      "2026-12-26T03:00:00.000Z",
    );
    await markPaidOk(
      orderId,
      "REF-RENDER-2",
      2_000_000,
      "2026-12-26T04:00:00.000Z",
    );
    await changeOk(
      orderId,
      "can_xu_ly",
      "da_xac_nhan",
      "Đã liên hệ khách xác nhận",
    );

    activeServerClient = staff.client;
    const page = await AdminOrderDetailPage({
      params: Promise.resolve({ id: orderId }),
    });
    const html = plainHtml(renderToStaticMarkup(page));

    expect(html).toContain("order-payments-heading");
    expect(html).toContain("Thanh toán");
    expect(html).toContain("REF-RENDER-1");
    expect(html).toContain("REF-RENDER-2");
    expect(html).toContain("Mã giao dịch:");
    expect(html).toContain(formatVnd(1_000_000));
    expect(html).toContain(formatVnd(2_000_000));
    expect(html).toContain(formatVnd(3_000_000));
    expect(html).toContain("Đã nhận");
    expect(html).toContain("Tổng đơn");
    expect(html).toContain(
      `Nhận thừa ${formatVnd(1_000_000)} so với tổng đơn.`,
    );
    expect(html).toContain(
      "Đã nhận 2 lần thanh toán cho đơn này, cần kiểm tra lại.",
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain(`Người thực hiện: ${ACTOR_SYSTEM_LABEL}`);
    expect(html).toContain("Người thực hiện: Nhân viên T31");
    expect(html).not.toContain(ACTOR_MISSING_LABEL);

    const codOrderId = await createOrder("cod", [
      { variantId: variant, quantity: 1 },
    ]);
    const codPage = await AdminOrderDetailPage({
      params: Promise.resolve({ id: codOrderId }),
    });
    const codHtml = plainHtml(renderToStaticMarkup(codPage));
    expect(codHtml).not.toContain("order-payments-heading");
    expect(codHtml).not.toContain("Chưa nhận được chuyển khoản nào.");

    // Khách đổi sang COD rồi vẫn quét mã QR cũ: nhân viên phải thấy tiền đã vào.
    await markPaidOk(
      codOrderId,
      "REF-RENDER-COD",
      1_000_000,
      "2026-12-26T05:00:00.000Z",
    );
    const paidCodPage = await AdminOrderDetailPage({
      params: Promise.resolve({ id: codOrderId }),
    });
    const paidCodHtml = plainHtml(renderToStaticMarkup(paidCodPage));
    expect(paidCodHtml).toContain("REF-RENDER-COD");
    expect(paidCodHtml).toContain("Đơn COD nhưng khách đã chuyển khoản");
  });

  it("trang chi tiết cảnh báo thiếu tiền và chưa nhận được chuyển khoản nào", async () => {
    const variant = await createVariant("admin-thieu", 10);
    const unpaidId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);
    activeServerClient = staff.client;

    const unpaidPage = await AdminOrderDetailPage({
      params: Promise.resolve({ id: unpaidId }),
    });
    const unpaidHtml = plainHtml(renderToStaticMarkup(unpaidPage));
    expect(unpaidHtml).toContain("order-payments-heading");
    expect(unpaidHtml).toContain("Chưa nhận được chuyển khoản nào.");
    expect(unpaidHtml).toContain(
      `Thiếu ${formatVnd(1_000_000)} so với tổng đơn.`,
    );

    const shortId = await createOrder("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await markPaidOk(
      shortId,
      "REF-THIEU",
      1_500_000,
      "2026-12-26T03:00:00.000Z",
    );
    const detail = await getAdminOrderDetail(
      staff.client,
      () => serviceClient,
      shortId,
    );
    expect(detail.ok).toBe(true);
    if (detail.ok) {
      expect(detail.order.paymentSummary).toEqual({
        received: 1_500_000,
        total: 2_000_000,
        shortfall: 500_000,
        overpaid: 0,
        count: 1,
        warnings: ["short"],
      });
    }

    const shortPage = await AdminOrderDetailPage({
      params: Promise.resolve({ id: shortId }),
    });
    const shortHtml = plainHtml(renderToStaticMarkup(shortPage));
    expect(shortHtml).toContain("REF-THIEU");
    expect(shortHtml).toContain(
      `Thiếu ${formatVnd(500_000)} so với tổng đơn.`,
    );
    expect(shortHtml).toContain('role="alert"');
    expect(shortHtml).not.toContain("Nhận thừa");
    expect(shortHtml).not.toContain("cần kiểm tra lại");
  });
});
