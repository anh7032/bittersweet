import { z } from "zod";
import { MAX_CART_LINES } from "./cart";

const PHONE_MESSAGE =
  "Nhập số điện thoại Việt Nam, ví dụ 0901\u00a0234\u00a0567.";

/** Đưa số Việt Nam về dạng 0xxxxxxxxx: bỏ dấu cách, chấm, gạch và đổi +84 thành 0. */
export const MIXED_CART_MESSAGE =
  "Giỏ có cả hàng mẫu và hàng bán thật. Bạn bỏ bớt một loại rồi đặt riêng nhé.";

export function normalizePhone(value: string): string {
  return value.replace(/[\s.()-]/g, "").replace(/^(?:\+84|84(?=\d{9}$))/, "0");
}

const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((value) => /^0(?:[35789]\d{8}|2\d{9})$/.test(value), PHONE_MESSAGE);

/** Ô nào cũng để trống được: đây chỉ là thông tin điền sẵn khi đặt hàng. */
export const profileSchema = z.strictObject({
  name: z.string().trim().max(100, "Tên tối đa 100 ký tự."),
  phone: z.union([z.string().trim().length(0), phoneSchema], PHONE_MESSAGE),
  address: z.string().trim().max(300, "Địa chỉ tối đa 300 ký tự."),
});

export type ProfileField = keyof z.infer<typeof profileSchema>;

export type ProfileState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<ProfileField, string>>;
};

export const lookupSchema = z.strictObject({
  code: z
    .string()
    .transform((value) => value.replace(/\s/g, "").toUpperCase())
    .refine(
      (value) => /^BS-\d{6}-[0-9A-F]{8}$/.test(value),
      "Mã đơn có dạng BS-261225-1A2B3C4D.",
    ),
  phone: phoneSchema,
});

export type LookupState = {
  message?: string;
  fieldErrors?: { code?: string; phone?: string };
};

export const checkoutSchema = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1, "Nhập tên người nhận.")
      .max(100, "Tên tối đa 100 ký tự."),
    phone: phoneSchema,
    email: z.union(
      [z.string().trim().length(0), z.string().trim().max(254).pipe(z.email())],
      "Email chưa đúng, ví dụ ten@gmail.com. Không cần thì để trống.",
    ),
    delivery: z.enum(["tai_tiem", "hcm", "tinh_khac"], "Chọn cách nhận hàng."),
    address: z.string().trim().max(300, "Địa chỉ tối đa 300 ký tự."),
    note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự."),
    paymentMethod: z.enum(["cod", "chuyen_khoan"]),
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

export type CheckoutField =
  | "name"
  | "phone"
  | "email"
  | "delivery"
  | "address"
  | "note";

export type CheckoutState =
  | { status: "idle" }
  | {
      status: "error";
      message: string;
      fieldErrors?: Partial<Record<CheckoutField, string>>;
      /** Giá hoặc tồn đã đổi: trang phải đọc lại giỏ trước khi khách đặt tiếp. */
      reload?: boolean;
    }
  | {
      status: "success";
      /** Trang đơn, hoặc trang quét mã QR khi khách chọn chuyển khoản. */
      href: string;
    };
