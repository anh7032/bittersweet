import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FORGOT_PASSWORD_MESSAGE,
  INVALID_LOGIN_MESSAGE,
  RATE_LIMIT_MESSAGE,
  ROLE_LABELS,
  forgotPasswordSchema,
  getSiteUrl,
  loginSchema,
  rateLimitKey,
  resetPasswordSchema,
  safeNextPath,
  signUpSchema,
} from "@/lib/auth";

const validSignUp = {
  email: "khach@vidu.test",
  password: "matkhau123",
  confirmPassword: "matkhau123",
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("signUpSchema", () => {
  it("chuẩn hóa email và nhận mật khẩu hợp lệ", () => {
    const parsed = signUpSchema.parse({
      ...validSignUp,
      email: "  Khach@Vidu.Test  ",
    });

    expect(parsed.email).toBe("khach@vidu.test");
    expect(parsed.password).toBe("matkhau123");
  });

  it("từ chối vai trò do trình duyệt gửi kèm", () => {
    expect(
      signUpSchema.safeParse({ ...validSignUp, role: "chu_tiem" }).success,
    ).toBe(false);
  });

  it.each([
    ["email rỗng", { email: "   " }],
    ["email sai dạng", { email: "khong-phai-email" }],
    ["mật khẩu ngắn", { password: "1234567", confirmPassword: "1234567" }],
    [
      "mật khẩu quá dài",
      { password: "a".repeat(73), confirmPassword: "a".repeat(73) },
    ],
    ["nhập lại không khớp", { confirmPassword: "matkhau456" }],
  ])("từ chối %s", (_label, patch) => {
    expect(signUpSchema.safeParse({ ...validSignUp, ...patch }).success).toBe(
      false,
    );
  });
});

describe("loginSchema và forgotPasswordSchema", () => {
  it("nhận đăng nhập hợp lệ và bỏ khoảng trắng thừa của email", () => {
    expect(
      loginSchema.parse({ email: " khach@vidu.test ", password: "123" }),
    ).toEqual({ email: "khach@vidu.test", password: "123" });
  });

  it("từ chối mật khẩu đăng nhập rỗng hoặc theo vai trò", () => {
    expect(
      loginSchema.safeParse({ email: "khach@vidu.test", password: "" }).success,
    ).toBe(false);
    expect(
      loginSchema.safeParse({
        email: "khach@vidu.test",
        password: "123",
        role: "chu_tiem",
      }).success,
    ).toBe(false);
  });

  it("từ chối email quên mật khẩu không hợp lệ", () => {
    expect(forgotPasswordSchema.safeParse({ email: "abc" }).success).toBe(false);
    expect(
      forgotPasswordSchema.safeParse({ email: "khach@vidu.test" }).success,
    ).toBe(true);
  });
});

describe("resetPasswordSchema", () => {
  it("bắt nhập lại mật khẩu mới khớp", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "matkhaumoi",
        confirmPassword: "matkhaumoi",
      }).success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({
        password: "matkhaumoi",
        confirmPassword: "matkhaumoi2",
      }).success,
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({
        password: "ngan",
        confirmPassword: "ngan",
      }).success,
    ).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("giữ đường dẫn nội bộ và bỏ qua đường dẫn ngoài", () => {
    expect(safeNextPath("/admin")).toBe("/admin");
    expect(safeNextPath("/tai-khoan?dat-lai=1")).toBe("/tai-khoan?dat-lai=1");
    expect(safeNextPath(null)).toBe("/tai-khoan");
    expect(safeNextPath("", "/admin")).toBe("/admin");
    expect(safeNextPath("https://evil.example")).toBe("/tai-khoan");
    expect(safeNextPath("//evil.example")).toBe("/tai-khoan");
    expect(safeNextPath("/\\evil.example")).toBe("/tai-khoan");
    expect(safeNextPath("/admin\r\nLocation: evil")).toBe("/tai-khoan");
    expect(safeNextPath("javascript:alert(1)")).toBe("/tai-khoan");
  });
});

describe("rateLimitKey", () => {
  it("không để lộ email gốc trong khóa giới hạn", () => {
    const key = rateLimitKey("login", "email", "Khach@Vidu.Test");

    expect(key).toMatch(/^login:email:[a-f0-9]{64}$/);
    expect(key).not.toContain("khach");
    expect(key).not.toContain("vidu");
    expect(key).not.toContain("@");
    expect(key).toBe(rateLimitKey("login", "email", "  khach@vidu.test "));
    expect(key).not.toBe(rateLimitKey("forgot", "email", "khach@vidu.test"));
  });

  it("cắt bớt địa chỉ IP dài", () => {
    const key = rateLimitKey("login", "ip", "a".repeat(100));

    expect(key).toBe(`login:ip:${"a".repeat(64)}`);
  });
});

describe("getSiteUrl", () => {
  it("bỏ dấu gạch cuối và dùng mặc định local khi chưa đặt", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://bittersweet.example/");
    expect(getSiteUrl()).toBe("https://bittersweet.example");

    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(getSiteUrl()).toBe("http://127.0.0.1:3000");

    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "tiem.vercel.app");
    expect(getSiteUrl()).toBe("https://tiem.vercel.app");
  });
});

describe("thông báo và nhãn vai trò", () => {
  it("giữ câu thông báo trung tính, không nhắc email cụ thể", () => {
    expect(INVALID_LOGIN_MESSAGE).toBe("Email hoặc mật khẩu không đúng.");
    expect(FORGOT_PASSWORD_MESSAGE).toBe(
      "Nếu email này có tài khoản, chúng tôi đã gửi liên kết đặt lại mật khẩu.",
    );
    expect(RATE_LIMIT_MESSAGE).toContain("quá nhiều lần");
    expect(ROLE_LABELS).toEqual({
      khach: "Khách",
      nhan_vien: "Nhân viên",
      chu_tiem: "Chủ tiệm",
    });
  });
});
