import {
  execFileSync,
  execSync,
  spawn,
  type ChildProcess,
} from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";
import { createPublicClient } from "@/lib/db";

const TEST_PASSWORD = "matkhau123";
const MIGRATION_PATH = fileURLToPath(
  new URL("../../supabase/migrations/20261225150000_het_han.sql", import.meta.url),
);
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

type ExpireResult = { expired: number; order_ids: string[] };
type OrderStatus = Database["public"]["Enums"]["order_status"];

let admin: SupabaseClient<Database>;
let anon: SupabaseClient<Database>;
let apiUrl = "";
let anonKey = "";
let suffix = "";
let categoryId = "";
let dbContainer = "";
let initialCronJob = "";
const productIds: string[] = [];
const variantIds: string[] = [];
const orderIds = new Set<string>();
const createdUserIds: string[] = [];
const activeLocks = new Set<ChildProcess>();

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

async function createVariant(label: string, stock: number): Promise<string> {
  const { data: product, error: productError } = await admin
    .from("products")
    .insert({
      category_id: categoryId,
      name: `Sản phẩm ${label}`,
      slug: `het-han-${label}-${suffix}`,
      price: 1_000_000,
      status: "published",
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
      sku: `EXP-${label}-${suffix}`,
      price: 1_000_000,
      stock,
      reserved: 0,
    })
    .select("id")
    .single();
  expect(variantError).toBeNull();
  variantIds.push(variant!.id);

  // Tạo stock_moves ban đầu để tổng stock_moves luôn khớp stock từ đầu.
  const { error: moveError } = await admin.from("stock_moves").insert({
    variant_id: variant!.id,
    quantity: stock,
    reason: "kiem_kho",
    note: "Ghi nhận tồn ban đầu",
  });
  expect(moveError).toBeNull();

  return variant!.id;
}

async function createOrderRow(
  paymentMethod: "chuyen_khoan" | "cod",
  items: { variantId: string; quantity: number }[],
): Promise<string> {
  const { data, error } = await admin.rpc("create_order", {
    p_idempotency_key: `expire-${randomUUID()}`,
    p_payment_method: paymentMethod,
    p_items: items,
  });
  expect(error).toBeNull();
  const order = data as { id: string };
  orderIds.add(order.id);
  return order.id;
}

async function updateOrder(
  orderId: string,
  patch: { status?: OrderStatus; expires_at?: string | null },
) {
  const { error } = await admin.from("orders").update(patch).eq("id", orderId);
  expect(error).toBeNull();
}

async function setExpired(orderId: string) {
  await updateOrder(orderId, {
    expires_at: new Date(Date.now() - 60_000).toISOString(),
  });
}

async function expireOrders(limit?: number): Promise<ExpireResult> {
  const { data, error } =
    limit === undefined
      ? await admin.rpc("expire_orders", {})
      : await admin.rpc("expire_orders", { p_limit: limit });
  expect(error).toBeNull();
  return data as unknown as ExpireResult;
}

async function readOrder(orderId: string) {
  const { data, error } = await admin
    .from("orders")
    .select("status, payment_method, expires_at")
    .eq("id", orderId)
    .single();
  expect(error).toBeNull();
  return data!;
}

async function readVariant(variantId: string) {
  const { data, error } = await admin
    .from("variants")
    .select("stock, reserved")
    .eq("id", variantId)
    .single();
  expect(error).toBeNull();
  return data!;
}

async function readMovesForOrder(orderId: string) {
  const { data, error } = await admin
    .from("stock_moves")
    .select("variant_id, order_id, quantity, reason, note")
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

  const { data, error } = await admin
    .from("stock_moves")
    .select("quantity")
    .eq("variant_id", variantId);
  expect(error).toBeNull();
  const total = (data ?? []).reduce((sum, move) => sum + move.quantity, 0);
  expect(total).toBe(expected.stock);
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

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  process.env.NEXT_PUBLIC_SUPABASE_URL = apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = env.serviceRoleKey;

  admin = createClient<Database>(apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false },
  });
  anon = createPublicClient();
  suffix = randomUUID().slice(0, 8);
  dbContainer = findDbContainer();

  initialCronJob = readCronJob();
  expect(initialCronJob).toBe(EXPECTED_CRON_JOB);
  // Tạm bỏ lịch trong lúc test để pg_cron không tự hết hạn đơn trước khi test gọi hàm.
  runSql(
    "select cron.unschedule(jobid) from cron.job where jobname = 'expire-orders';",
  );

  const { data: category, error: categoryError } = await admin
    .from("categories")
    .insert({ name: "Danh mục hết hạn", slug: `het-han-${suffix}` })
    .select("id")
    .single();
  expect(categoryError).toBeNull();
  categoryId = category!.id;
});

afterAll(async () => {
  for (const child of activeLocks) {
    child.kill();
  }
  activeLocks.clear();

  if (!admin) return;

  for (const id of createdUserIds) {
    await admin.auth.admin.deleteUser(id);
  }

  const ids = [...orderIds];
  if (ids.length > 0) {
    await admin.from("stock_moves").delete().in("order_id", ids);
    await admin.from("order_items").delete().in("order_id", ids);
    await admin.from("orders").delete().in("id", ids);
  }

  const variantIdsToDelete = variantIds.filter(Boolean);
  if (variantIdsToDelete.length > 0) {
    await admin
      .from("stock_moves")
      .delete()
      .in("variant_id", variantIdsToDelete);
    await admin
      .from("order_items")
      .delete()
      .in("variant_id", variantIdsToDelete);
    await admin.from("variants").delete().in("id", variantIdsToDelete);
  }

  const productIdsToDelete = productIds.filter(Boolean);
  if (productIdsToDelete.length > 0) {
    await admin.from("products").delete().in("id", productIdsToDelete);
  }

  if (categoryId) {
    await admin.from("categories").delete().eq("id", categoryId);
  }

  if (dbContainer) {
    runSql(RESCHEDULE_CRON_SQL);
  }
});

describe("expire_orders", () => {
  it("quá hạn thì chuyển het_han, trả tồn đúng một lần và ghi stock_moves", async () => {
    const variantA = await createVariant("qua-han-a", 10);
    const variantB = await createVariant("qua-han-b", 5);
    const orderId = await createOrderRow("chuyen_khoan", [
      { variantId: variantA, quantity: 2 },
      { variantId: variantB, quantity: 1 },
    ]);
    await setExpired(orderId);

    await expectStock(variantA, { stock: 8, reserved: 2 });
    await expectStock(variantB, { stock: 4, reserved: 1 });

    const first = await expireOrders();
    expect(first).toEqual({ expired: 1, order_ids: [orderId] });

    expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });
    await expectStock(variantA, { stock: 10, reserved: 0 });
    await expectStock(variantB, { stock: 5, reserved: 0 });

    const moves = await readMovesForOrder(orderId);
    const expiredMoves = moves.filter((move) => move.reason === "het_han");
    expect(expiredMoves).toHaveLength(2);
    expect(expiredMoves).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          variant_id: variantA,
          order_id: orderId,
          quantity: 2,
          reason: "het_han",
          note: "Trả hàng do quá hạn thanh toán",
        }),
        expect.objectContaining({
          variant_id: variantB,
          order_id: orderId,
          quantity: 1,
          reason: "het_han",
          note: "Trả hàng do quá hạn thanh toán",
        }),
      ]),
    );

    const second = await expireOrders();
    expect(second).toEqual({ expired: 0, order_ids: [] });
    expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });
    await expectStock(variantA, { stock: 10, reserved: 0 });
    await expectStock(variantB, { stock: 5, reserved: 0 });
    expect(await readMovesForOrder(orderId)).toHaveLength(moves.length);
  });

  it("chạy song song chỉ trả tồn một lần", async () => {
    const variant = await createVariant("song-song", 10);
    const orderId = await createOrderRow("chuyen_khoan", [
      { variantId: variant, quantity: 3 },
    ]);
    await setExpired(orderId);

    const results = await Promise.all([
      expireOrders(1000),
      expireOrders(1000),
    ]);

    expect(results.reduce((sum, result) => sum + result.expired, 0)).toBe(1);
    expect(results.flatMap((result) => result.order_ids)).toEqual([orderId]);

    expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });
    await expectStock(variant, { stock: 10, reserved: 0 });

    const expiredMoves = (await readMovesForOrder(orderId)).filter(
      (move) => move.reason === "het_han",
    );
    expect(expiredMoves).toEqual([
      expect.objectContaining({
        variant_id: variant,
        order_id: orderId,
        quantity: 3,
        reason: "het_han",
      }),
    ]);
  });

  it("đơn chưa tới hạn giữ nguyên", async () => {
    const variant = await createVariant("chua-toi-han", 10);
    const orderId = await createOrderRow("chuyen_khoan", [
      { variantId: variant, quantity: 1 },
    ]);

    const result = await expireOrders(1000);
    expect(result.order_ids).not.toContain(orderId);

    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
      payment_method: "chuyen_khoan",
    });
    await expectStock(variant, { stock: 9, reserved: 1 });
    expect(
      (await readMovesForOrder(orderId)).filter(
        (move) => move.reason === "het_han",
      ),
    ).toHaveLength(0);
  });

  it("đơn COD không bao giờ hết hạn", async () => {
    const variant = await createVariant("cod", 10);
    const orderId = await createOrderRow("cod", [
      { variantId: variant, quantity: 2 },
    ]);
    await setExpired(orderId);

    const result = await expireOrders(1000);
    expect(result.order_ids).not.toContain(orderId);
    expect(await readOrder(orderId)).toMatchObject({
      status: "da_xac_nhan",
      payment_method: "cod",
    });
    await expectStock(variant, { stock: 8, reserved: 2 });

    // Kể cả khi dữ liệu COD bị đặt nhầm trạng thái chờ thanh toán và quá hạn.
    const oddVariant = await createVariant("cod-cho-thanh-toan", 10);
    const oddOrderId = await createOrderRow("cod", [
      { variantId: oddVariant, quantity: 1 },
    ]);
    await updateOrder(oddOrderId, {
      status: "cho_thanh_toan",
      expires_at: new Date(Date.now() - 60_000).toISOString(),
    });

    const second = await expireOrders(1000);
    expect(second.order_ids).not.toContain(oddOrderId);
    expect(await readOrder(oddOrderId)).toMatchObject({
      status: "cho_thanh_toan",
      payment_method: "cod",
    });
    await expectStock(oddVariant, { stock: 9, reserved: 1 });
    expect(
      (await readMovesForOrder(oddOrderId)).filter(
        (move) => move.reason === "het_han",
      ),
    ).toHaveLength(0);
  });

  it("đơn đã xác nhận giữ nguyên dù quá hạn", async () => {
    const variant = await createVariant("da-xac-nhan", 10);
    const orderId = await createOrderRow("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await updateOrder(orderId, {
      status: "da_xac_nhan",
      expires_at: new Date(Date.now() - 60_000).toISOString(),
    });

    const result = await expireOrders(1000);
    expect(result.order_ids).not.toContain(orderId);
    expect(await readOrder(orderId)).toMatchObject({ status: "da_xac_nhan" });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(
      (await readMovesForOrder(orderId)).filter(
        (move) => move.reason === "het_han",
      ),
    ).toHaveLength(0);
  });

  it("đơn đang bị giao dịch khác khóa thì bỏ qua, không treo", async () => {
    const variant = await createVariant("dang-khoa", 10);
    const orderId = await createOrderRow("chuyen_khoan", [
      { variantId: variant, quantity: 2 },
    ]);
    await setExpired(orderId);

    const lock = await holdOrderLock(orderId);
    let result: ExpireResult;
    try {
      const response = await withTimeout(
        Promise.resolve(admin.rpc("expire_orders", { p_limit: 1000 })),
        5_000,
        "expire_orders bị treo khi đơn đang bị khóa",
      );
      expect(response.error).toBeNull();
      result = response.data as unknown as ExpireResult;
    } finally {
      await lock.release();
    }

    expect(result.expired).toBe(0);
    expect(result.order_ids).not.toContain(orderId);
    expect(await readOrder(orderId)).toMatchObject({
      status: "cho_thanh_toan",
    });
    await expectStock(variant, { stock: 8, reserved: 2 });
    expect(
      (await readMovesForOrder(orderId)).filter(
        (move) => move.reason === "het_han",
      ),
    ).toHaveLength(0);

    const afterRelease = await expireOrders(1000);
    expect(afterRelease.expired).toBe(1);
    expect(afterRelease.order_ids).toContain(orderId);
    expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });
    await expectStock(variant, { stock: 10, reserved: 0 });
  });

  it("giới hạn số đơn mỗi lần chạy và từ chối giới hạn sai", async () => {
    const variant = await createVariant("gioi-han", 10);
    const created: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const orderId = await createOrderRow("chuyen_khoan", [
        { variantId: variant, quantity: 1 },
      ]);
      await updateOrder(orderId, {
        expires_at: new Date(Date.now() - 60_000 - index * 1_000).toISOString(),
      });
      created.push(orderId);
    }

    const first = await expireOrders(2);
    expect(first.expired).toBe(2);
    expect(first.order_ids).toHaveLength(2);
    for (const orderId of first.order_ids) {
      expect(created).toContain(orderId);
      expect(await readOrder(orderId)).toMatchObject({ status: "het_han" });
    }
    const remaining = created.filter((id) => !first.order_ids.includes(id));
    expect(remaining).toHaveLength(1);
    expect(await readOrder(remaining[0])).toMatchObject({
      status: "cho_thanh_toan",
    });
    await expectStock(variant, { stock: 9, reserved: 1 });

    const second = await expireOrders(2);
    expect(second).toEqual({ expired: 1, order_ids: [remaining[0]] });
    expect(await readOrder(remaining[0])).toMatchObject({ status: "het_han" });
    await expectStock(variant, { stock: 10, reserved: 0 });
    expect(
      (await readMovesForOrder(remaining[0])).filter(
        (move) => move.reason === "het_han",
      ),
    ).toHaveLength(1);

    const zero = await admin.rpc("expire_orders", { p_limit: 0 });
    expect(zero.error).not.toBeNull();
    expect(zero.data).toBeNull();

    const tooMany = await admin.rpc("expire_orders", { p_limit: 1001 });
    expect(tooMany.error).not.toBeNull();
    expect(tooMany.data).toBeNull();
  });

  it("khách không gọi được expire_orders", async () => {
    const anonCall = await anon.rpc("expire_orders", { p_limit: 10 });
    expect(anonCall.error).not.toBeNull();
    expect(anonCall.data).toBeNull();

    const email = `expire-khach-${suffix}@vidu.test`;
    const { data: created, error: createUserError } =
      await admin.auth.admin.createUser({
        email,
        password: TEST_PASSWORD,
        email_confirm: true,
      });
    expect(createUserError).toBeNull();
    createdUserIds.push(created.user!.id);

    const customer = createAuthClient();
    const { error: signInError } = await customer.auth.signInWithPassword({
      email,
      password: TEST_PASSWORD,
    });
    expect(signInError).toBeNull();

    const customerCall = await customer.rpc("expire_orders", { p_limit: 10 });
    expect(customerCall.error).not.toBeNull();
    expect(customerCall.data).toBeNull();

    const staffCall = await expireOrders(10);
    expect(staffCall).toEqual({ expired: 0, order_ids: [] });
  });
});

describe("pg_cron", () => {
  it("có đúng một lịch mỗi phút và chạy lại migration không tạo job trùng", () => {
    expect(initialCronJob).toBe(EXPECTED_CRON_JOB);

    const migrationSql = readFileSync(MIGRATION_PATH, "utf8");
    runSql(migrationSql);
    expect(readCronJob()).toBe(EXPECTED_CRON_JOB);

    runSql(migrationSql);
    expect(readCronJob()).toBe(EXPECTED_CRON_JOB);
  });
});
