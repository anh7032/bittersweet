import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { refreshPendingOrdersAction } from "@/app/admin/actions";
import AdminPage from "@/app/admin/page";
import { AdminAccessError, loadPendingOrders } from "@/lib/admin";
import type { Database } from "@/lib/database.types";

let activeServerClient: SupabaseClient<Database> | null = null;
let serviceClient: SupabaseClient<Database> | null = null;
const redirectMock = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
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
let apiUrl = "";
let anonKey = "";
let suffix = "";
const createdUserIds: string[] = [];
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

async function createUserWithRole(role: "khach" | "nhan_vien" | "chu_tiem") {
  const email = `admin-test-${role}-${randomUUID().slice(0, 8)}@vidu.test`;
  const client = createAuthClient();
  const { data, error } = await client.auth.signUp({
    email,
    password: TEST_PASSWORD,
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

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  suffix = randomUUID().slice(0, 8).toUpperCase();

  serviceClient = createClient<Database>(apiUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const fixtures: Array<{
    code: string;
    status: Database["public"]["Enums"]["order_status"];
    payment_method: Database["public"]["Enums"]["payment_method"];
    total: number;
  }> = [
    {
      code: `BS-T40-${suffix}-CXL`,
      status: "can_xu_ly",
      payment_method: "chuyen_khoan",
      total: 3_200_000,
    },
    {
      code: `BS-T40-${suffix}-COD`,
      status: "da_xac_nhan",
      payment_method: "cod",
      total: 1_850_000,
    },
    {
      code: `BS-T40-${suffix}-DONE`,
      status: "hoan_tat",
      payment_method: "cod",
      total: 900_000,
    },
  ];

  for (const row of fixtures) {
    const { data, error } = await serviceClient
      .from("orders")
      .insert({
        code: row.code,
        idempotency_key: `idem-${row.code}`,
        payment_method: row.payment_method,
        status: row.status,
        total: row.total,
      })
      .select("id")
      .single();
    expect(error).toBeNull();
    createdOrderIds.push(data!.id);
  }
});

afterAll(async () => {
  if (createdOrderIds.length > 0) {
    await serviceClient!.from("orders").delete().in("id", createdOrderIds);
  }
  for (const id of createdUserIds) {
    await serviceClient!.auth.admin.deleteUser(id);
  }
});

describe("phân quyền server action và đọc đơn quản trị (database local)", () => {
  it("người chưa đăng nhập gọi thẳng server action và hàm đọc đơn đều bị từ chối", async () => {
    const guest = createAuthClient();
    activeServerClient = guest;

    await expect(refreshPendingOrdersAction()).rejects.toBeInstanceOf(
      AdminAccessError,
    );
    await expect(refreshPendingOrdersAction()).rejects.toMatchObject({
      reason: "unauthenticated",
    });

    const spyService = vi.fn(() => serviceClient!);
    await expect(loadPendingOrders(guest, spyService)).rejects.toMatchObject({
      reason: "unauthenticated",
    });
    expect(spyService).not.toHaveBeenCalled();

    await expect(AdminPage()).rejects.toThrow(
      "REDIRECT:/tai-khoan/dang-nhap?next=/admin",
    );
  });

  it("tài khoản khách gọi thẳng server action và hàm đọc đơn đều bị từ chối", async () => {
    const customer = await createUserWithRole("khach");
    activeServerClient = customer.client;

    await expect(refreshPendingOrdersAction()).rejects.toMatchObject({
      reason: "forbidden",
    });

    const spyService = vi.fn(() => serviceClient!);
    await expect(
      loadPendingOrders(customer.client, spyService),
    ).rejects.toMatchObject({ reason: "forbidden" });
    expect(spyService).not.toHaveBeenCalled();

    await expect(AdminPage()).rejects.toThrow(
      "REDIRECT:/tai-khoan?loi=khong-co-quyen",
    );
  });

  it("nhân viên và chủ tiệm đọc được đúng đơn cần xử lý qua server action và trang /admin", async () => {
    const staff = await createUserWithRole("nhan_vien");
    activeServerClient = staff.client;

    const actionResult = await refreshPendingOrdersAction();
    expect(actionResult.ok).toBe(true);
    if (actionResult.ok) {
      const codes = actionResult.orders.map((o) => o.code);
      expect(codes).toContain(`BS-T40-${suffix}-CXL`);
      expect(codes).toContain(`BS-T40-${suffix}-COD`);
      expect(codes).not.toContain(`BS-T40-${suffix}-DONE`);
      expect(codes.indexOf(`BS-T40-${suffix}-CXL`)).toBeLessThan(
        codes.indexOf(`BS-T40-${suffix}-COD`),
      );
    }

    // Đơn gấp cũ vẫn đứng đầu dù có hơn 100 đơn mới hơn.
    const { data: extra, error: extraError } = await serviceClient!
      .from("orders")
      .insert(
        Array.from({ length: 101 }, (_, index) => ({
          code: `BS-T40-${suffix}-N${index}`,
          idempotency_key: `idem-${suffix}-n${index}`,
          payment_method: "chuyen_khoan" as const,
          status: "cho_thanh_toan" as const,
          total: 100_000,
        })),
      )
      .select("id");
    expect(extraError).toBeNull();
    createdOrderIds.push(...extra!.map((row) => row.id));

    const crowded = await refreshPendingOrdersAction();
    expect(crowded.ok && crowded.orders.map((o) => o.code)).toContain(
      `BS-T40-${suffix}-CXL`,
    );

    const owner = await createUserWithRole("chu_tiem");
    activeServerClient = owner.client;

    const page = await AdminPage();
    const html = renderToStaticMarkup(page);
    expect(html).toContain("Đơn cần xử lý");
    expect(html).toContain("Chủ tiệm");
    expect(html).toContain(`BS-T40-${suffix}-CXL`);
    expect(html).toContain(`BS-T40-${suffix}-COD`);
    expect(html).not.toContain(`BS-T40-${suffix}-DONE`);
  });
});
