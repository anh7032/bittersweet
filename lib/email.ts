import { after } from "next/server";
import { getSiteUrl } from "./auth";
import { formatVnd } from "./money";
import { DELIVERIES, type Delivery } from "./shipping";
import { SHOP } from "./shop";
import { createServiceSupabaseClient } from "./supabase/server";

const RESEND_URL = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

/** Thiếu khóa hoặc địa chỉ gửi thì web vẫn bán hàng, chỉ không gửi email. */
export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export type ConfirmationOrder = {
  id: string;
  code: string;
  payment_method: "cod" | "chuyen_khoan";
  delivery: string | null;
  shipping_fee: number;
  total: number;
  order_items: {
    product_name: string;
    variant_name: string;
    quantity: number;
    line_total: number;
  }[];
};

/** Không ghi tên, số điện thoại hay địa chỉ: khách gõ nhầm email thì người lạ sẽ nhận thư này. */
export function confirmationEmail(order: ConfirmationOrder) {
  const url = `${getSiteUrl()}/don-hang/${order.id}`;
  const pickup = order.delivery === "tai_tiem";
  const lines = [
    ...order.order_items.map((item) => [
      `${item.quantity} × ${item.product_name}, ${item.variant_name}`,
      formatVnd(item.line_total),
    ]),
    ["Phí giao", order.shipping_fee === 0 ? "Miễn phí" : formatVnd(order.shipping_fee)],
    ["Tổng cộng", formatVnd(order.total)],
  ];
  const notes = [
    order.payment_method === "chuyen_khoan"
      ? "Tiệm đã nhận được tiền chuyển khoản."
      : pickup
        ? "Bạn trả tiền khi tới tiệm nhận hàng."
        : "Bạn trả tiền mặt khi nhận hàng.",
    pickup
      ? `Nhận tại ${SHOP.address}. Mở cửa ${SHOP.hours}.`
      : (DELIVERIES[order.delivery as Delivery] ?? ""),
    `Cần đổi thông tin hay hủy đơn, bạn gọi ${SHOP.phone}.`,
  ].filter(Boolean);

  return {
    subject: `Bittersweet đã nhận đơn ${order.code}`,
    text: [
      `Tiệm đã nhận đơn ${order.code} của bạn.`,
      "",
      ...lines.map(([label, value]) => `${label}: ${value}`),
      "",
      ...notes,
      "",
      `Xem đơn: ${url}`,
    ].join("\n"),
    html: `<!doctype html>
<html lang="vi">
<body style="margin:0;padding:24px;background:#ffffff;color:#2b0711;font-family:Arial,sans-serif;font-size:16px;line-height:1.6">
<div style="max-width:560px;margin:0 auto">
<p style="margin:0 0 16px;font-size:24px;font-weight:bold;color:#5a0f26">Bittersweet</p>
<p>Tiệm đã nhận đơn <strong>${escapeHtml(order.code)}</strong> của bạn.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:16px 0">
${lines
  .map(
    ([label, value], index) =>
      `<tr${index === lines.length - 1 ? ' style="font-weight:bold"' : ""}><td style="padding:8px 8px 8px 0;border-top:1px solid #e5d5d8">${escapeHtml(label)}</td><td align="right" style="padding:8px 0;border-top:1px solid #e5d5d8;white-space:nowrap">${escapeHtml(value)}</td></tr>`,
  )
  .join("\n")}
</table>
${notes.map((note) => `<p style="margin:0 0 8px">${escapeHtml(note)}</p>`).join("\n")}
<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;background:#5a0f26;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:bold">Xem đơn hàng</a></p>
</div>
</body>
</html>`,
  };
}

async function send(
  orderId: string,
  to: string,
  message: ReturnType<typeof confirmationEmail>,
): Promise<boolean> {
  // Thử hai lần. Resend nhớ khóa này 24 giờ nên lần sau không thành email thứ hai.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `xac-nhan-don-${orderId}`,
          "User-Agent": "bittersweet",
        },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to, ...message }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return true;
      // Chỉ ghi mã lỗi: câu trả lời của Resend có thể chứa email khách.
      console.error("Resend từ chối email xác nhận đơn", orderId, response.status);
      if (response.status < 500 && response.status !== 429) return false;
    } catch (error) {
      console.error(
        "Không gọi được Resend",
        orderId,
        error instanceof Error ? error.name : "",
      );
    }
  }
  return false;
}

/**
 * Gửi email xác nhận, mỗi đơn một lần. Không bao giờ ném lỗi, vì đơn đã đặt xong rồi.
 * shortcut: Resend hỏng cả hai lần thì thôi, thêm nút gửi lại ở quản trị khi có khách báo thiếu.
 */
export async function sendOrderConfirmation(orderId: string): Promise<void> {
  if (!isEmailConfigured()) return;
  try {
    const service = createServiceSupabaseClient();
    // Giành quyền gửi trước: chỉ một lần gọi đổi được dòng này.
    const { data: order, error } = await service
      .from("orders")
      .update({ confirmation_sent_at: new Date().toISOString() })
      .eq("id", orderId)
      .eq("status", "da_xac_nhan")
      .is("confirmation_sent_at", null)
      .not("recipient_email", "is", null)
      .select(
        "id, code, payment_method, delivery, shipping_fee, total, recipient_email, order_items(product_name, variant_name, quantity, line_total)",
      )
      .maybeSingle();
    if (error) throw new Error("Không đọc được đơn để gửi email", { cause: error });
    if (!order?.recipient_email) return;

    if (!(await send(orderId, order.recipient_email, confirmationEmail(order)))) {
      await service
        .from("orders")
        .update({ confirmation_sent_at: null })
        .eq("id", orderId);
    }
  } catch (error) {
    console.error("Không gửi được email xác nhận đơn", orderId, error);
  }
}

/** Gửi sau khi đã trả lời khách hoặc payOS, để email chậm không giữ ai phải đợi. */
export function queueOrderConfirmation(orderId: string): void {
  if (isEmailConfigured()) after(() => sendOrderConfirmation(orderId));
}
