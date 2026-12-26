"use server";

import { after } from "next/server";
import { queueOrderConfirmation } from "@/lib/email";
import { loadOrderSummary, switchOrderToCod } from "@/lib/orders";
import { cancelPayosPaymentLink } from "@/lib/payos";

/** Trang chờ hỏi lại mỗi vài giây: đơn còn đợi khách chuyển khoản không. */
export async function isWaitingAction(id: string): Promise<boolean> {
  return (await loadOrderSummary(id))?.status === "cho_thanh_toan";
}

export async function switchToCodAction(id: string): Promise<boolean> {
  const result = await switchOrderToCod(id);
  if (!result.ok) return false;
  queueOrderConfirmation(id);

  const { paymentLinkId } = result;
  // Khách không phải đợi payOS. Hủy mã QR lỗi thì đơn vẫn đúng: tiền vào đơn COD được báo cho nhân viên.
  if (paymentLinkId) after(() => cancelPayosPaymentLink(paymentLinkId));
  return true;
}
