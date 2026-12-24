import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  createClient,
  type SupabaseClient,
} from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import AdminPage from "@/app/admin/page";
import type { Database } from "@/lib/database.types";
import {
  FORGOT_PASSWORD_MESSAGE,
  INVALID_LOGIN_MESSAGE,
  PASSWORD_RESET_MESSAGE,
  RATE_LIMIT_MESSAGE,
  applyNewPassword,
  attemptLogin,
  confirmRecoveryToken,
  getAdminAccess,
  registerAccount,
  requestPasswordReset,
} from "@/lib/auth";

let activeServerClient: SupabaseClient<Database> | null = null;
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
  createServiceSupabaseClient: () => activeServerClient,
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
const NEW_PASSWORD = "matkhaumoi456";
const SITE_URL = "http://127.0.0.1:3000";

let apiUrl = "";
let anonKey = "";
let serviceRoleKey = "";
let admin: SupabaseClient<Database>;
let suffix = "";
let emailCounter = 0;
const createdUserIds: string[] = [];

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

function nextEmail(label: string): string {
  emailCounter += 1;
  return `auth-${label}-${emailCounter}-${suffix}@vidu.test`;
}

async function signUpCustomer(label: string) {
  const email = nextEmail(label);
  const client = createAuthClient();
  // Cố tình gửi kèm vai trò cao để chắc database bỏ qua metadata người dùng.
  const { data, error } = await client.auth.signUp({
    email,
    password: TEST_PASSWORD,
    options: { data: { role: "chu_tiem" } },
  });
  expect(error).toBeNull();
  expect(data.user).toBeTruthy();
  createdUserIds.push(data.user!.id);

  return { email, userId: data.user!.id, client };
}

async function clearRateLimits() {
  const { error } = await admin
    .from("auth_rate_limits")
    .delete()
    .neq("bucket", "");
  expect(error).toBeNull();
}

beforeAll(async () => {
  const env = localEnv();
  apiUrl = env.apiUrl;
  anonKey = env.anonKey;
  serviceRoleKey = env.serviceRoleKey;
  process.env.NEXT_PUBLIC_SUPABASE_URL = apiUrl;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
  process.env.SUPABASE_SERVICE_ROLE_KEY = serviceRoleKey;
  process.env.NEXT_PUBLIC_SITE_URL = SITE_URL;

  admin = createClient<Database>(apiUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  suffix = randomUUID().slice(0, 8);
  await clearRateLimits();
});

afterAll(async () => {
  for (const id of createdUserIds) {
    await admin.auth.admin.deleteUser(id);
  }
  await clearRateLimits();
});

describe("đăng ký và vai trò", () => {
  it("đăng ký qua hàm tài khoản tạo hồ sơ khách", async () => {
    const email = nextEmail("dangky");
    const client = createAuthClient();

    const state = await registerAccount(client, {
      email,
      password: TEST_PASSWORD,
      confirmPassword: TEST_PASSWORD,
    });
    expect(state.status).toBe("success");

    const { data: userData, error: userError } = await client.auth.getUser();
    expect(userError).toBeNull();
    createdUserIds.push(userData.user!.id);

    const { data: profile, error } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", userData.user!.id)
      .single();
    expect(error).toBeNull();
    expect(profile).toEqual({ id: userData.user!.id, role: "khach" });
  });

  it("trigger bỏ qua metadata role gửi từ trình duyệt", async () => {
    const user = await signUpCustomer("metadata");
    const { data: profile, error } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.userId)
      .single();
    expect(error).toBeNull();
    expect(profile?.role).toBe("khach");
  });

  it("khách không tự đổi được vai trò của mình", async () => {
    const user = await signUpCustomer("doivai");

    const { error: updateError } = await user.client
      .from("profiles")
      .update({ role: "chu_tiem" })
      .eq("id", user.userId);
    expect(updateError).not.toBeNull();

    const { data: updated, error: selectError } = await user.client
      .from("profiles")
      .update({ role: "chu_tiem" })
      .eq("id", user.userId)
      .select("role");
    expect(selectError).not.toBeNull();
    expect(updated ?? []).toHaveLength(0);

    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.userId)
      .single();
    expect(profile?.role).toBe("khach");
  });

  it("khách chỉ đọc được hồ sơ của mình, không đọc được của người khác", async () => {
    const victim = await signUpCustomer("nanhan");
    const customer = await signUpCustomer("doccuatoi");

    const { data: ownRows, error: ownError } = await customer.client
      .from("profiles")
      .select("id, role");
    expect(ownError).toBeNull();
    expect(ownRows).toEqual([{ id: customer.userId, role: "khach" }]);

    const { data: otherRows, error: otherError } = await customer.client
      .from("profiles")
      .select("id, role")
      .eq("id", victim.userId);
    expect(otherError).toBeNull();
    expect(otherRows ?? []).toHaveLength(0);

    const anon = createClient<Database>(apiUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: anonRows, error: anonError } = await anon
      .from("profiles")
      .select("id");
    expect(anonRows ?? []).toHaveLength(0);
    expect(anonError).not.toBeNull();
  });
});

describe("chặn /admin ở server", () => {
  it("khách mở /admin bị từ chối", async () => {
    const guest = createAuthClient();
    activeServerClient = guest;
    await expect(AdminPage()).rejects.toThrow(
      "REDIRECT:/tai-khoan/dang-nhap?next=/admin",
    );

    const customer = await signUpCustomer("vao-admin");
    activeServerClient = customer.client;
    await expect(AdminPage()).rejects.toThrow(
      "REDIRECT:/tai-khoan?loi=khong-co-quyen",
    );
    expect(redirectMock).toHaveBeenCalledWith(
      "/tai-khoan?loi=khong-co-quyen",
    );
  });

  it("nhân viên và chủ tiệm vào được trang quản trị tạm", async () => {
    expect(await getAdminAccess(createAuthClient())).toEqual({
      allowed: false,
      reason: "unauthenticated",
    });

    const customer = await signUpCustomer("vao-admin-duoc");
    expect(await getAdminAccess(customer.client)).toEqual({
      allowed: false,
      reason: "forbidden",
    });

    const { error: promoteError } = await admin
      .from("profiles")
      .update({ role: "nhan_vien" })
      .eq("id", customer.userId);
    expect(promoteError).toBeNull();

    const staffAccess = await getAdminAccess(customer.client);
    expect(staffAccess.allowed).toBe(true);
    if (staffAccess.allowed) {
      expect(staffAccess.role).toBe("nhan_vien");
    }

    const { error: ownerError } = await admin
      .from("profiles")
      .update({ role: "chu_tiem" })
      .eq("id", customer.userId);
    expect(ownerError).toBeNull();
    expect(await getAdminAccess(customer.client)).toMatchObject({
      allowed: true,
      role: "chu_tiem",
    });

    activeServerClient = customer.client;
    const page = await AdminPage();
    const html = renderToStaticMarkup(page);
    expect(html).toContain("Khu vực quản trị");
    expect(html).toContain("Chủ tiệm");
  });
});

describe("đăng nhập, quên và đặt lại mật khẩu", () => {
  it("báo lỗi đăng nhập giống nhau cho email có và không có tài khoản", async () => {
    const existing = await signUpCustomer("dangnhap");
    const wrongExisting = await attemptLogin(
      createAuthClient(),
      admin,
      { email: existing.email, password: "sai-mat-khau" },
      "198.51.100.10",
    );
    const wrongOther = await attemptLogin(
      createAuthClient(),
      admin,
      { email: nextEmail("khongco"), password: "sai-mat-khau" },
      "198.51.100.11",
    );

    expect(wrongExisting).toEqual({
      status: "error",
      message: INVALID_LOGIN_MESSAGE,
    });
    expect(wrongOther).toEqual({
      status: "error",
      message: INVALID_LOGIN_MESSAGE,
    });
  });

  it("giới hạn số lần đăng nhập sai theo email", async () => {
    const user = await signUpCustomer("gioitu-dangnhap");
    const client = createAuthClient();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const state = await attemptLogin(
        client,
        admin,
        { email: user.email, password: "sai-mat-khau" },
        `198.51.100.${30 + attempt}`,
      );
      expect(state).toEqual({
        status: "error",
        message: INVALID_LOGIN_MESSAGE,
      });
    }

    const blockedWrong = await attemptLogin(
      client,
      admin,
      { email: user.email, password: "sai-mat-khau" },
      "198.51.100.40",
    );
    expect(blockedWrong).toEqual({
      status: "error",
      message: RATE_LIMIT_MESSAGE,
    });

    const blockedCorrect = await attemptLogin(
      client,
      admin,
      { email: user.email, password: TEST_PASSWORD },
      "198.51.100.41",
    );
    expect(blockedCorrect).toEqual({
      status: "error",
      message: RATE_LIMIT_MESSAGE,
    });
  });

  it("quên mật khẩu trả lời trung tính cho email có và không có tài khoản", async () => {
    const existing = await signUpCustomer("quenmatkhau");
    const redirectTo = `${SITE_URL}/tai-khoan/xac-thuc`;

    const stateExisting = await requestPasswordReset(
      createAuthClient(),
      admin,
      { email: existing.email },
      "198.51.100.50",
      redirectTo,
    );
    const stateOther = await requestPasswordReset(
      createAuthClient(),
      admin,
      { email: nextEmail("chualap") },
      "198.51.100.51",
      redirectTo,
    );

    expect(stateExisting).toEqual({
      status: "success",
      message: FORGOT_PASSWORD_MESSAGE,
    });
    expect(stateOther).toEqual({
      status: "success",
      message: FORGOT_PASSWORD_MESSAGE,
    });
  });

  it("giới hạn số lần yêu cầu quên mật khẩu", async () => {
    const email = nextEmail("gioitu-quen");
    const redirectTo = `${SITE_URL}/tai-khoan/xac-thuc`;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const state = await requestPasswordReset(
        createAuthClient(),
        admin,
        { email },
        `198.51.100.${60 + attempt}`,
        redirectTo,
      );
      expect(state).toEqual({
        status: "success",
        message: FORGOT_PASSWORD_MESSAGE,
      });
    }

    const blocked = await requestPasswordReset(
      createAuthClient(),
      admin,
      { email },
      "198.51.100.70",
      redirectTo,
    );
    expect(blocked).toEqual({
      status: "error",
      message: RATE_LIMIT_MESSAGE,
    });
  });

  it("xác thực token đặt lại rồi đổi được sang mật khẩu mới", async () => {
    const user = await signUpCustomer("datlai");
    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: "recovery",
        email: user.email,
      });
    expect(linkError).toBeNull();
    const tokenHash = linkData.properties?.hashed_token;
    if (!tokenHash) {
      throw new Error("Không tạo được token đặt lại mật khẩu");
    }

    expect(await confirmRecoveryToken(createAuthClient(), "token-sai")).toBe(
      false,
    );
    expect(
      await applyNewPassword(createAuthClient(), {
        password: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      }),
    ).toEqual({
      status: "error",
      message: "Liên kết đặt lại mật khẩu đã hết hạn. Hãy yêu cầu liên kết mới.",
    });

    const resetClient = createAuthClient();
    expect(await confirmRecoveryToken(resetClient, tokenHash)).toBe(true);
    expect(
      await applyNewPassword(resetClient, {
        password: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      }),
    ).toEqual({ status: "success", message: PASSWORD_RESET_MESSAGE });

    const loginClient = createAuthClient();
    const { error: oldError } = await loginClient.auth.signInWithPassword({
      email: user.email,
      password: TEST_PASSWORD,
    });
    expect(oldError).not.toBeNull();

    const { error: newError } = await loginClient.auth.signInWithPassword({
      email: user.email,
      password: NEW_PASSWORD,
    });
    expect(newError).toBeNull();
  });
});
