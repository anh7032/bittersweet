import { z } from "zod";
import { queueOrderConfirmation } from "@/lib/email";
import {
  isPayosConfigured,
  verifyPayosWebhookSignature,
  vietnamDateTimeToUtcIso,
} from "@/lib/payos";
import { orderStatusSchema } from "@/lib/order-status";
import { createServiceSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const payosWebhookDataSchema = z.object({
  orderCode: z.number().int().positive(),
  amount: z.number().int().nonnegative(),
  reference: z.string().trim().min(1).max(200),
  transactionDateTime: z.string().min(1),
  code: z.string(),
});

const payosWebhookBodySchema = z.object({
  code: z.string().optional(),
  desc: z.string().optional(),
  success: z.boolean().optional(),
  data: payosWebhookDataSchema,
  signature: z.string().min(1),
});

const markPaidResultSchema = z.object({
  duplicate: z.boolean(),
  order_id: z.uuid(),
  from_status: orderStatusSchema,
  to_status: orderStatusSchema,
  amount: z.number().int(),
  paid_at: z.string().min(1),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, { status });
}

export async function POST(request: Request): Promise<Response> {
  if (!isPayosConfigured()) {
    return jsonResponse({ ok: false, error: "not_configured" }, 503);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400);
  }

  if (!isRecord(payload)) {
    return jsonResponse({ ok: false, error: "invalid_payload" }, 400);
  }

  // Kiểm chữ ký trên data gốc trước khi Zod lọc để chịu được trường mới payOS thêm.
  const rawData = payload.data;
  const signature = payload.signature;
  if (
    !isRecord(rawData) ||
    typeof signature !== "string" ||
    !verifyPayosWebhookSignature(rawData, signature)
  ) {
    return jsonResponse({ ok: false, error: "invalid_signature" }, 401);
  }

  const parsed = payosWebhookBodySchema.safeParse(payload);
  if (!parsed.success) {
    return jsonResponse({ ok: false, error: "invalid_payload" }, 400);
  }

  const data = parsed.data.data;
  // Chỉ giao dịch thành công mới được ghi nhận.
  if (data.code !== "00") {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  // Tiền đã vào thật (chữ ký đúng): giờ lạ thì lấy giờ nhận, không bỏ giao dịch.
  const paidAt =
    vietnamDateTimeToUtcIso(data.transactionDateTime) ??
    new Date().toISOString();

  let service;
  try {
    service = createServiceSupabaseClient();
  } catch {
    return jsonResponse({ ok: false, error: "server_error" }, 500);
  }

  const { data: order, error: orderError } = await service
    .from("orders")
    .select("id")
    .eq("payment_code", data.orderCode)
    .maybeSingle();

  if (orderError) {
    return jsonResponse({ ok: false, error: "server_error" }, 500);
  }

  // Chữ ký đúng nhưng không có đơn: dữ liệu mẫu lúc đăng ký webhook, trả 200.
  if (!order) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  const { data: paidResult, error: paidError } = await service.rpc(
    "mark_paid",
    {
      p_order_id: order.id,
      p_reference: data.reference,
      p_amount: data.amount,
      p_paid_at: paidAt,
    },
  );

  if (paidError) {
    return jsonResponse({ ok: false, error: "server_error" }, 500);
  }

  const parsedPaid = markPaidResultSchema.safeParse(paidResult);
  if (!parsedPaid.success) {
    return jsonResponse({ ok: false, error: "server_error" }, 500);
  }

  queueOrderConfirmation(order.id);

  return jsonResponse({ ok: true, duplicate: parsedPaid.data.duplicate }, 200);
}
