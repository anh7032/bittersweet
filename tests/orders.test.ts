import { describe, expect, it } from "vitest";
import { createOrderSchema, orderResultSchema } from "@/lib/orders";

const validItem = {
  variantId: "00000000-0000-4000-8000-000000000001",
  quantity: 2,
};

describe("createOrderSchema", () => {
  it("nhận đầu vào hợp lệ và cắt khoảng trắng của mã chống gửi trùng", () => {
    const parsed = createOrderSchema.parse({
      idempotencyKey: "  ma-don-1  ",
      paymentMethod: "chuyen_khoan",
      items: [validItem],
    });

    expect(parsed).toEqual({
      idempotencyKey: "ma-don-1",
      paymentMethod: "chuyen_khoan",
      items: [validItem],
    });
  });

  it("từ chối giá hoặc tổng tiền do trình duyệt gửi kèm", () => {
    expect(
      createOrderSchema.safeParse({
        idempotencyKey: "ma-don-1",
        paymentMethod: "cod",
        items: [{ ...validItem, price: 1 }],
      }).success,
    ).toBe(false);

    expect(
      createOrderSchema.safeParse({
        idempotencyKey: "ma-don-1",
        paymentMethod: "cod",
        total: 1,
        items: [validItem],
      }).success,
    ).toBe(false);
  });

  it.each([
    ["thiếu món", { items: [] }],
    ["mã rỗng", { idempotencyKey: "   " }],
    ["phương thức lạ", { paymentMethod: "tien_mat" }],
    ["mã biến thể không phải uuid", { items: [{ ...validItem, variantId: "abc" }] }],
    ["số lượng 0", { items: [{ ...validItem, quantity: 0 }] }],
    ["số lượng âm", { items: [{ ...validItem, quantity: -1 }] }],
    ["số lượng lẻ", { items: [{ ...validItem, quantity: 1.5 }] }],
  ])("từ chối %s", (_label, patch) => {
    expect(
      createOrderSchema.safeParse({
        idempotencyKey: "ma-don-1",
        paymentMethod: "cod",
        items: [validItem],
        ...patch,
      }).success,
    ).toBe(false);
  });
});

describe("orderResultSchema", () => {
  it("nhận kết quả đơn do database trả về", () => {
    const parsed = orderResultSchema.parse({
      id: "00000000-0000-4000-8000-000000000002",
      code: "BS-261223-ABCDEF12",
      status: "cho_thanh_toan",
      payment_method: "chuyen_khoan",
      total: 2500000,
      expires_at: "2026-12-23T21:15:00+00:00",
      created_at: "2026-12-23T21:00:00+00:00",
      idempotent: false,
    });

    expect(parsed.total).toBe(2500000);
    expect(parsed.idempotent).toBe(false);
  });

  it("từ chối trạng thái lạ", () => {
    expect(
      orderResultSchema.safeParse({
        id: "00000000-0000-4000-8000-000000000002",
        code: "BS-261223-ABCDEF12",
        status: "khong_co",
        payment_method: "cod",
        total: 0,
        expires_at: null,
        created_at: "2026-12-23T21:00:00+00:00",
        idempotent: false,
      }).success,
    ).toBe(false);
  });
});
