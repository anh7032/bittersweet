import { createHash } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "./database.types";
import type { AuthClient } from "./supabase/server";

export type UserRole = Database["public"]["Enums"]["user_role"];

export const ROLE_LABELS: Record<UserRole, string> = {
  khach: "Khách",
  nhan_vien: "Nhân viên",
  chu_tiem: "Chủ tiệm",
};

export const INVALID_LOGIN_MESSAGE = "Email hoặc mật khẩu không đúng.";
export const RATE_LIMIT_MESSAGE =
  "Bạn đã thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.";
export const FORGOT_PASSWORD_MESSAGE =
  "Nếu email này có tài khoản, chúng tôi đã gửi liên kết đặt lại mật khẩu.";
export const PASSWORD_RESET_MESSAGE = "Đã đặt lại mật khẩu.";
export const GENERIC_SIGNUP_ERROR =
  "Không đăng ký được. Hãy kiểm tra email hoặc thử đăng nhập.";

export const AUTH_RATE_LIMITS = {
  loginEmail: { max: 5, windowSeconds: 15 * 60 },
  loginIp: { max: 20, windowSeconds: 10 * 60 },
  forgotEmail: { max: 3, windowSeconds: 30 * 60 },
  forgotIp: { max: 10, windowSeconds: 15 * 60 },
  lookupCode: { max: 5, windowSeconds: 15 * 60 },
  lookupIp: { max: 20, windowSeconds: 15 * 60 },
  orderPhone: { max: 5, windowSeconds: 60 * 60 },
  orderIp: { max: 20, windowSeconds: 60 * 60 },
  returnOrder: { max: 5, windowSeconds: 60 * 60 },
  returnIp: { max: 20, windowSeconds: 60 * 60 },
} as const;

export type AuthField = "email" | "password" | "confirmPassword";

export type AuthFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<AuthField, string>>;
  /** Email vừa gõ, trả lại form để khách không phải nhập lại khi có lỗi. */
  email?: string;
};

const emailSchema = z
  .string()
  .trim()
  .min(1, "Nhập email.")
  .max(254, "Email quá dài.")
  .pipe(z.email("Email không hợp lệ."))
  .transform((value) => value.toLowerCase());

const passwordSchema = z
  .string()
  .min(8, "Mật khẩu cần ít nhất 8 ký tự.")
  .max(72, "Mật khẩu tối đa 72 ký tự.");

export const signUpSchema = z
  .strictObject({
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu nhập lại không khớp.",
  });

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z
    .string()
    .min(1, "Nhập mật khẩu.")
    .max(72, "Mật khẩu tối đa 72 ký tự."),
});

export const forgotPasswordSchema = z.strictObject({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .strictObject({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu nhập lại không khớp.",
  });

function fieldErrorsFrom(error: z.ZodError): Partial<Record<AuthField, string>> {
  const fields: Partial<Record<AuthField, string>> = {};

  for (const issue of error.issues) {
    const key = issue.path[0];
    if (
      (key === "email" || key === "password" || key === "confirmPassword") &&
      !fields[key]
    ) {
      fields[key] = issue.message;
    }
  }

  return fields;
}

export function safeNextPath(
  value: string | null | undefined,
  fallback = "/tai-khoan",
): string {
  if (!value) return fallback;
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f]/.test(value)
  ) {
    return fallback;
  }
  return value;
}

export function getSiteUrl(): string {
  // Vercel tự cho biết tên miền chính, nên quên đặt biến thì link trong email vẫn đúng.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (vercel ? `https://${vercel}` : "http://127.0.0.1:3000")
  ).replace(/\/+$/, "");
}

type LimitAction = "login" | "forgot" | "lookup" | "order" | "return";
type LimitKind = "ip" | "email" | "code" | "phone";

export function rateLimitKey(
  action: LimitAction,
  kind: LimitKind,
  value: string,
): string {
  if (kind === "ip") {
    return `${action}:ip:${value.slice(0, 64)}`;
  }

  const digest = createHash("sha256")
    .update(value.trim().toLowerCase())
    .digest("hex");
  return `${action}:${kind}:${digest}`;
}

export async function consumeRateLimit(
  service: AuthClient,
  bucket: string,
  max: number,
  windowSeconds: number,
): Promise<boolean> {
  const { data, error } = await service.rpc("consume_auth_attempt", {
    p_bucket: bucket,
    p_max: max,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    throw new Error(`Không kiểm được giới hạn số lần thử: ${error.message}`);
  }

  const result = z.object({ allowed: z.boolean() }).parse(data);
  return result.allowed;
}

type LimitCheck = {
  action: LimitAction;
  kind: LimitKind;
  value: string;
  max: number;
  windowSeconds: number;
};

export async function allowAttempts(
  service: AuthClient,
  checks: LimitCheck[],
): Promise<boolean> {
  for (const check of checks) {
    const allowed = await consumeRateLimit(
      service,
      rateLimitKey(check.action, check.kind, check.value),
      check.max,
      check.windowSeconds,
    );
    if (!allowed) return false;
  }
  return true;
}

export async function registerAccount(
  supabase: AuthClient,
  input: { email: string; password: string; confirmPassword: string },
): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại thông tin đăng ký.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { email, password } = parsed.data;
  // Không gửi vai trò lên; database luôn tạo hồ sơ khách cho tài khoản mới.
  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error) {
    return { status: "error", message: GENERIC_SIGNUP_ERROR };
  }

  if (!data.session) {
    return {
      status: "success",
      message: "Kiểm tra email để xác nhận tài khoản rồi đăng nhập.",
    };
  }

  return { status: "success", message: "Đã tạo tài khoản." };
}

export async function attemptLogin(
  supabase: AuthClient,
  service: AuthClient,
  input: { email: string; password: string },
  clientIp: string,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại email và mật khẩu.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { email, password } = parsed.data;
  const allowed = await allowAttempts(service, [
    {
      action: "login",
      kind: "email",
      value: email,
      ...AUTH_RATE_LIMITS.loginEmail,
    },
    {
      action: "login",
      kind: "ip",
      value: clientIp,
      ...AUTH_RATE_LIMITS.loginIp,
    },
  ]);

  if (!allowed) {
    return { status: "error", message: RATE_LIMIT_MESSAGE };
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { status: "error", message: INVALID_LOGIN_MESSAGE };
  }

  return { status: "success" };
}

export async function requestPasswordReset(
  supabase: AuthClient,
  service: AuthClient,
  input: { email: string },
  clientIp: string,
  redirectTo: string,
): Promise<AuthFormState> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại email.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { email } = parsed.data;
  const allowed = await allowAttempts(service, [
    {
      action: "forgot",
      kind: "email",
      value: email,
      ...AUTH_RATE_LIMITS.forgotEmail,
    },
    {
      action: "forgot",
      kind: "ip",
      value: clientIp,
      ...AUTH_RATE_LIMITS.forgotIp,
    },
  ]);

  if (!allowed) {
    return { status: "error", message: RATE_LIMIT_MESSAGE };
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo,
  });
  if (error) {
    // Cố ý bỏ qua lỗi để câu trả lời không lộ email nào đã có tài khoản.
  }

  return { status: "success", message: FORGOT_PASSWORD_MESSAGE };
}

export async function confirmRecoveryToken(
  supabase: AuthClient,
  tokenHash: string,
): Promise<boolean> {
  const parsed = z.string().trim().min(1).max(512).safeParse(tokenHash);
  if (!parsed.success) return false;

  const { error } = await supabase.auth.verifyOtp({
    type: "recovery",
    token_hash: parsed.data,
  });
  return !error;
}

export async function applyNewPassword(
  supabase: AuthClient,
  input: { password: string; confirmPassword: string },
): Promise<AuthFormState> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại mật khẩu mới.",
      fieldErrors: fieldErrorsFrom(parsed.error),
    };
  }

  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user) {
    return {
      status: "error",
      message: "Liên kết đặt lại mật khẩu đã hết hạn. Hãy yêu cầu liên kết mới.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) {
    return {
      status: "error",
      message:
        "Không đặt lại được mật khẩu. Hãy thử mật khẩu khác hoặc yêu cầu liên kết mới.",
    };
  }

  return { status: "success", message: PASSWORD_RESET_MESSAGE };
}

export type AdminAccess =
  | { allowed: true; user: User; role: "nhan_vien" | "chu_tiem" }
  | { allowed: false; reason: "unauthenticated" | "forbidden" };

export async function getAdminAccess(
  supabase: AuthClient,
): Promise<AdminAccess> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { allowed: false, reason: "unauthenticated" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  if (profileError || !profile) {
    return { allowed: false, reason: "forbidden" };
  }

  if (profile.role !== "nhan_vien" && profile.role !== "chu_tiem") {
    return { allowed: false, reason: "forbidden" };
  }

  return { allowed: true, user: data.user, role: profile.role };
}

export type CurrentAccount = {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  phone: string;
  address: string;
};

export async function getCurrentAccount(
  supabase: AuthClient,
): Promise<CurrentAccount | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, phone, address")
    .eq("id", data.user.id)
    .maybeSingle();

  return {
    id: data.user.id,
    email: data.user.email ?? "",
    role: profile?.role ?? "khach",
    name: profile?.full_name ?? "",
    phone: profile?.phone ?? "",
    address: profile?.address ?? "",
  };
}
