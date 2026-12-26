import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "@/next.config";
import { placeOrder } from "@/lib/orders";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("header bảo vệ", () => {
  it("áp cho mọi đường dẫn, không cho trang khác nhúng web vào khung", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/:path*");

    const headers = Object.fromEntries(
      rules[0].headers.map(({ key, value }) => [key, value]),
    );
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

describe("log khi đặt hàng lỗi", () => {
  it("không chép tên, số điện thoại, địa chỉ của khách", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "khoa-thu");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Đúng dạng PostgreSQL trả về khi một dòng vi phạm ràng buộc.
    rpc.mockResolvedValue({
      data: null,
      error: {
        code: "23514",
        message: 'new row for relation "orders" violates check constraint',
        details: "Failing row contains (Khách Thử, 0900000000, 1 Đường Thử).",
        hint: null,
      },
    });

    const result = await placeOrder({
      idempotencyKey: "thu-log",
      paymentMethod: "cod",
      items: [],
      recipient: {
        name: "Khách Thử",
        phone: "0900000000",
        delivery: "hcm",
        address: "1 Đường Thử",
      },
      shippingFee: 0,
      expectedTotal: 0,
      allowSample: false,
    } as unknown as Parameters<typeof placeOrder>[0]);

    expect(result).toEqual({ ok: false, reason: "unknown" });
    const written = JSON.stringify(log.mock.calls);
    expect(written).toContain("23514");
    expect(written).not.toMatch(/Khách Thử|0900000000|Đường Thử/);
  });
});
