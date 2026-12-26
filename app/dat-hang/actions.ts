"use server";

import { z } from "zod";
import { loadCartVariantsAction } from "../gio-hang/actions";
import {
  allowAttempts,
  AUTH_RATE_LIMITS,
  getCurrentAccount,
  RATE_LIMIT_MESSAGE,
} from "@/lib/auth";
import { priceCart } from "@/lib/cart";
import {
  checkoutSchema,
  type CheckoutField,
  type CheckoutState,
} from "@/lib/checkout";
import { getClientIp } from "@/lib/client-ip";
import { queueOrderConfirmation } from "@/lib/email";
import { placeOrder } from "@/lib/orders";
import { isPayosConfigured } from "@/lib/payos";
import { shippingFee } from "@/lib/shipping";
import { SHOP } from "@/lib/shop";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

const CHANGED_MESSAGE =
  "Giá hoặc số hàng còn lại vừa đổi. Bạn xem lại tổng tiền rồi đặt lại nhé.";
const FAILED_MESSAGE = `Chưa đặt được đơn. Bạn thử lại, hoặc gọi ${SHOP.phone}.`;

function readItems(value: FormDataEntryValue | null): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

export async function placeOrderAction(
  _previous: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const text = (name: string) => String(formData.get(name) ?? "");
  const parsed = checkoutSchema.safeParse({
    name: text("name"),
    phone: text("phone"),
    email: text("email"),
    delivery: text("delivery"),
    address: text("address"),
    note: text("note"),
    paymentMethod: text("paymentMethod") || "cod",
    idempotencyKey: text("idempotencyKey"),
    expectedTotal: text("expectedTotal"),
    items: readItems(formData.get("items")),
  });

  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors;
    const fieldErrors: Partial<Record<CheckoutField, string>> = {};
    for (const field of ["name", "phone", "email", "delivery", "address", "note"] as const) {
      const message = errors[field]?.[0];
      if (message) fieldErrors[field] = message;
    }
    return {
      status: "error",
      message:
        Object.keys(fieldErrors).length > 0
          ? "Bạn sửa các ô được đánh dấu rồi đặt lại nhé."
          : FAILED_MESSAGE,
      fieldErrors,
    };
  }

  const input = parsed.data;
  if (input.paymentMethod === "chuyen_khoan" && !isPayosConfigured()) {
    return {
      status: "error",
      message:
        "Tiệm đang tạm ngưng nhận chuyển khoản. Bạn chọn trả tiền khi nhận hàng nhé.",
    };
  }
  const variants = await loadCartVariantsAction(
    input.items.map((item) => item.variantId),
  );
  if (!variants) return { status: "error", message: FAILED_MESSAGE };

  // Giá, tồn, cỡ giao đều đọc từ database, không nhận từ trình duyệt.
  const { lines, total: subtotal } = priceCart(
    input.items.map((item) => ({ ...item, seenPrice: 0 })),
    variants,
  );
  if (lines.some((line) => line.problem)) {
    return { status: "error", message: CHANGED_MESSAGE, reload: true };
  }

  const fee = shippingFee(
    variants.map((variant) => variant.shipSize),
    input.delivery,
    subtotal,
  );
  if (fee === null) {
    return {
      status: "error",
      message: `Đơn có hàng cồng kềnh. Bạn chọn nhận tại tiệm, hoặc gọi ${SHOP.phone} để tiệm báo phí giao.`,
    };
  }

  // Chặn đặt đơn ảo hàng loạt để giữ hết hàng trong kho.
  const allowed = await allowAttempts(createServiceSupabaseClient(), [
    {
      action: "order",
      kind: "phone",
      value: input.phone,
      ...AUTH_RATE_LIMITS.orderPhone,
    },
    {
      action: "order",
      kind: "ip",
      value: await getClientIp(),
      ...AUTH_RATE_LIMITS.orderIp,
    },
  ]);
  if (!allowed) return { status: "error", message: RATE_LIMIT_MESSAGE };

  const account = await getCurrentAccount(await createServerSupabaseClient());

  const result = await placeOrder({
    idempotencyKey: input.idempotencyKey,
    paymentMethod: input.paymentMethod,
    items: input.items,
    recipient: {
      name: input.name,
      phone: input.phone,
      email: input.email || null,
      delivery: input.delivery,
      address: input.delivery === "tai_tiem" ? null : input.address,
      note: input.note || null,
    },
    shippingFee: fee,
    expectedTotal: input.expectedTotal,
    allowSample: account !== null && account.role !== "khach",
    userId: account?.id,
  });

  if (result.ok) {
    // Đơn chuyển khoản chưa xác nhận thì hàm này tự bỏ qua, webhook sẽ gửi sau.
    queueOrderConfirmation(result.id);
    const page = result.paymentMethod === "cod" ? "don-hang" : "thanh-toan";
    return { status: "success", href: `/${page}/${result.id}` };
  }
  switch (result.reason) {
    case "stock":
    case "total":
      return { status: "error", message: CHANGED_MESSAGE, reload: true };
    case "sample":
      return {
        status: "error",
        message: "Giỏ đang có hàng mẫu, tiệm chưa bán món này.",
      };
    default:
      return { status: "error", message: FAILED_MESSAGE };
  }
}
