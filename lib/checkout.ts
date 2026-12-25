import { z } from "zod";
import { MAX_CART_LINES } from "./cart";

/** Đưa số Việt Nam về dạng 0xxxxxxxxx: bỏ dấu cách, chấm, gạch và đổi +84 thành 0. */
export function normalizePhone(value: string): string {
  return value.replace(/[\s.()-]/g, "").replace(/^(?:\+84|84(?=\d{9}$))/, "0");
}

export const checkoutSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, "Nhập tên người nhận.")
      .max(100, "Tên tối đa 100 ký tự."),
    phone: z
      .string()
      .transform(normalizePhone)
      .refine(
        (value) => /^0(?:[35789]\d{8}|2\d{9})$/.test(value),
        "Nhập số điện thoại Việt Nam, ví dụ 0901 234 567.",
      ),
    delivery: z.enum(["tai_tiem", "hcm", "tinh_khac"], "Chọn cách nhận hàng."),
    address: z.string().trim().max(300, "Địa chỉ tối đa 300 ký tự."),
    note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự."),
    idempotencyKey: z.uuid(),
    expectedTotal: z.coerce.number().int().min(0),
    items: z
      .array(
        z.strictObject({
          variantId: z.uuid(),
          quantity: z.number().int().min(1).max(999_999),
        }),
      )
      .min(1)
      .max(MAX_CART_LINES),
  })
  .refine(
    (value) => value.delivery === "tai_tiem" || value.address.length >= 10,
    {
      path: ["address"],
      message: "Nhập đủ số nhà, đường, phường xã và tỉnh thành.",
    },
  );

export type CheckoutField = "name" | "phone" | "delivery" | "address" | "note";

export type CheckoutState =
  | { status: "idle" }
  | {
      status: "error";
      message: string;
      fieldErrors?: Partial<Record<CheckoutField, string>>;
      /** Giá hoặc tồn đã đổi: trang phải đọc lại giỏ trước khi khách đặt tiếp. */
      reload?: boolean;
    }
  | { status: "success"; orderId: string };
