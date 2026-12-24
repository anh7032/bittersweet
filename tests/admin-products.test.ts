import { describe, expect, it, vi } from "vitest";
import { AdminAccessError } from "@/lib/admin";
import {
  createAdminProduct,
  createAdminVariant,
  deleteAdminProduct,
  deleteAdminVariant,
  getAdminProductDetail,
  getAdminProductFormOptions,
  INVALID_PRICE_MESSAGE,
  listAdminProducts,
  parseVndInteger,
  productValidatedSchema,
  sanitizeSearchTerm,
  setAdminProductStatus,
  setAdminVariantActive,
  slugifyVietnamese,
  updateAdminProduct,
  updateAdminVariant,
  variantCreateSchema,
  variantUpdateSchema,
} from "@/lib/admin-products";
import type { AuthClient } from "@/lib/supabase/server";

const SAMPLE_CAT = "11111111-1111-4111-8111-111111111111";
const SAMPLE_PROD = "22222222-2222-4222-8222-222222222222";
const SAMPLE_VAR = "33333333-3333-4333-8333-333333333333";

function mockAuth(
  user: { id: string; email: string } | null,
  role?: "khach" | "nhan_vien" | "chu_tiem",
): AuthClient {
  return {
    auth: {
      getUser: async () => ({
        data: { user },
        error: user ? null : new Error("No session"),
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: role ? { role } : null,
            error: role ? null : new Error("No profile"),
          }),
        }),
      }),
    }),
  } as unknown as AuthClient;
}

describe("slugifyVietnamese và sanitizeSearchTerm", () => {
  it("tạo slug không dấu từ tiếng Việt, kể cả chữ đ/Đ", () => {
    expect(slugifyVietnamese("Đàn tranh 17 dây — Gỗ hương")).toBe(
      "dan-tranh-17-day-go-huong",
    );
    expect(slugifyVietnamese("Guitar Acoustic Yamaha F310")).toBe(
      "guitar-acoustic-yamaha-f310",
    );
  });

  it("loại bỏ ký tự phá cú pháp lọc PostgREST", () => {
    expect(sanitizeSearchTerm("guitar,status.eq.draft(%)")).toBe(
      "guitar status eq draft",
    );
  });
});

describe("kiểm giá tiền và chặn sửa tồn kho", () => {
  it("chỉ nhận số nguyên đồng không âm", () => {
    expect(parseVndInteger("0")).toBe(0);
    expect(parseVndInteger("2900000")).toBe(2_900_000);
    expect(parseVndInteger("  150000 ")).toBe(150_000);

    for (const bad of ["-1", "-500000", "100.5", "100,5", "1e5", "", "abc", "2.900.000"]) {
      expect(parseVndInteger(bad)).toBeNull();
    }
  });

  it.each([-1, -2900000, 100.5, "-1000", "100.5", "100,5", "2000000001"])(
    "từ chối giá sản phẩm không hợp lệ: %s",
    (badPrice) => {
      const res = productValidatedSchema.safeParse({
        name: "Guitar thử",
        slug: "",
        categoryId: SAMPLE_CAT,
        brandId: "",
        description: "",
        price: badPrice,
        status: "draft",
      });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toBeDefined();
      }
    },
  );

  it("từ chối giá biến thể âm hoặc số lẻ", () => {
    for (const badPrice of [-10, 99.9, "-500", "99.9"]) {
      const res = variantCreateSchema.safeParse({
        productId: SAMPLE_PROD,
        name: "Màu gỗ",
        sku: "SKU-01",
        color: "",
        size: "",
        price: badPrice,
        isActive: true,
      });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues.some((i) => i.message === INVALID_PRICE_MESSAGE)).toBe(true);
      }
    }
  });

  it("từ chối dữ liệu cố tình gửi kèm stock hoặc reserved ở biến thể", () => {
    expect(
      variantCreateSchema.safeParse({
        productId: SAMPLE_PROD,
        name: "Màu gỗ",
        sku: "SKU-01",
        color: "",
        size: "",
        price: 1_000_000,
        isActive: true,
        stock: 99,
      }).success,
    ).toBe(false);

    expect(
      variantUpdateSchema.safeParse({
        productId: SAMPLE_PROD,
        variantId: SAMPLE_VAR,
        name: "Màu gỗ",
        sku: "SKU-01",
        color: "",
        size: "",
        price: 1_000_000,
        isActive: true,
        reserved: 5,
      }).success,
    ).toBe(false);
  });
});

describe("chặn người không có quyền trước khi chạm service role", () => {
  it.each([
    ["chưa đăng nhập", mockAuth(null), "unauthenticated"],
    ["khách", mockAuth({ id: "u1", email: "khach@vidu.test" }, "khach"), "forbidden"],
  ] as const)("từ chối %s trên toàn bộ hàm đọc/ghi sản phẩm", async (_label, client, reason) => {
    const getService = vi.fn();

    const calls = [
      () => listAdminProducts(client, getService, {}),
      () => getAdminProductDetail(client, getService, SAMPLE_PROD),
      () => getAdminProductFormOptions(client, getService),
      () => createAdminProduct(client, getService, {}),
      () => updateAdminProduct(client, getService, SAMPLE_PROD, {}),
      () => setAdminProductStatus(client, getService, SAMPLE_PROD, "archived"),
      () => deleteAdminProduct(client, getService, SAMPLE_PROD),
      () => createAdminVariant(client, getService, {}),
      () => updateAdminVariant(client, getService, {}),
      () => setAdminVariantActive(client, getService, SAMPLE_PROD, SAMPLE_VAR, false),
      () => deleteAdminVariant(client, getService, SAMPLE_PROD, SAMPLE_VAR),
    ];

    for (const run of calls) {
      await expect(run()).rejects.toSatisfy(
        (err) => err instanceof AdminAccessError && err.reason === reason,
      );
    }
    expect(getService).not.toHaveBeenCalled();
  });
});
