import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { orderStatusSchema } from "./order-status";
import {
  createServiceSupabaseClient,
  type AuthClient,
} from "./supabase/server";

export const PAYOS_API_BASE_URL = "https://api-merchant.payos.vn";
export const PAYOS_TIMEOUT_MS = 10_000;
export const PAYOS_DESCRIPTION_PREFIX = "BS";
export const PAYOS_DESCRIPTION_MAX_LENGTH = 9;
export const PAYOS_SITE_URL_DEFAULT = "http://127.0.0.1:3000";

export const PAYOS_NOT_CONFIGURED_MESSAGE = "Chưa cấu hình thanh toán payOS.";
export const PAYOS_ORDER_NOT_FOUND_MESSAGE = "Không tìm thấy đơn hàng.";
export const PAYOS_ORDER_INVALID_MESSAGE = "Mã đơn hàng không hợp lệ.";
export const PAYOS_ORDER_NOT_PAYABLE_MESSAGE =
  "Đơn hàng không còn chờ thanh toán chuyển khoản.";
export const PAYOS_ORDER_EXPIRED_MESSAGE = "Đơn hàng đã quá hạn thanh toán.";
export const PAYOS_DESCRIPTION_TOO_LONG_MESSAGE =
  "Mã thanh toán của đơn quá dài.";
export const PAYOS_LOAD_ORDER_ERROR_MESSAGE =
  "Không tải được thông tin đơn hàng. Vui lòng thử lại.";
export const PAYOS_SAVE_LINK_ERROR_MESSAGE =
  "Không lưu được mã thanh toán payOS. Vui lòng thử lại.";
export const PAYOS_TIMEOUT_MESSAGE =
  "payOS không phản hồi kịp. Vui lòng thử lại.";
export const PAYOS_CONNECTION_ERROR_MESSAGE =
  "Không kết nối được payOS. Vui lòng thử lại.";
export const PAYOS_RESPONSE_ERROR_MESSAGE =
  "payOS trả về lỗi. Vui lòng thử lại.";
export const PAYOS_INVALID_RESPONSE_MESSAGE =
  "Phản hồi payOS không hợp lệ. Vui lòng thử lại.";

type PayosConfig = {
  clientId: string;
  apiKey: string;
  checksumKey: string;
};

function payosConfig(): PayosConfig | null {
  const clientId = process.env.PAYOS_CLIENT_ID?.trim();
  const apiKey = process.env.PAYOS_API_KEY?.trim();
  const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim();

  if (!clientId || !apiKey || !checksumKey) return null;

  return { clientId, apiKey, checksumKey };
}

/** Thiếu khóa payOS thì web vẫn chạy COD, không gọi payOS. */
export function isPayosConfigured(): boolean {
  return payosConfig() !== null;
}

export type PaymentLinkSignatureInput = {
  amount: number;
  cancelUrl: string;
  description: string;
  orderCode: number;
  returnUrl: string;
};

export function buildPaymentLinkSignaturePayload(
  input: PaymentLinkSignatureInput,
): string {
  return [
    `amount=${input.amount}`,
    `cancelUrl=${input.cancelUrl}`,
    `description=${input.description}`,
    `orderCode=${input.orderCode}`,
    `returnUrl=${input.returnUrl}`,
  ].join("&");
}

export function signPaymentLinkInput(
  input: PaymentLinkSignatureInput,
  checksumKey: string,
): string {
  return createHmac("sha256", checksumKey)
    .update(buildPaymentLinkSignaturePayload(input))
    .digest("hex");
}

/**
 * Chữ ký webhook payOS chỉ ký object data: khóa sắp theo alphabet, nối
 * key=value bằng &, null/undefined thành rỗng, không URL-encode.
 */
export function buildWebhookSignaturePayload(
  data: Record<string, unknown>,
): string {
  return Object.keys(data)
    .sort()
    .map((key) => {
      const value = data[key];
      let text: string;
      if (value === null || value === undefined) {
        text = "";
      } else if (typeof value === "object") {
        text = JSON.stringify(value);
      } else {
        text = String(value);
      }
      return `${key}=${text}`;
    })
    .join("&");
}

export function signPayosWebhookData(
  data: Record<string, unknown>,
  checksumKey: string,
): string {
  return createHmac("sha256", checksumKey)
    .update(buildWebhookSignaturePayload(data))
    .digest("hex");
}

export function verifyPayosWebhookSignature(
  data: Record<string, unknown>,
  signature: string,
  checksumKey: string | undefined = process.env.PAYOS_CHECKSUM_KEY?.trim(),
): boolean {
  if (!checksumKey || !signature) return false;

  const expected = signPayosWebhookData(data, checksumKey);
  const expectedBuffer = Buffer.from(expected, "utf8");
  const providedBuffer = Buffer.from(signature, "utf8");

  if (expectedBuffer.length !== providedBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, providedBuffer);
}

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const VIETNAM_DATE_TIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/;

/** payOS gửi transactionDateTime theo giờ Việt Nam (UTC+7), database lưu UTC. */
export function vietnamDateTimeToUtcIso(value: string): string | null {
  const match = VIETNAM_DATE_TIME_PATTERN.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);

  if (
    year < 1970 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const utcMs =
    Date.UTC(year, month - 1, day, hour, minute, second) - VIETNAM_OFFSET_MS;
  const date = new Date(utcMs);
  if (Number.isNaN(date.getTime())) return null;

  // Date.UTC tự cộng ngày khi ngày không có thật (31/02...), nên đối chiếu lại.
  const check = new Date(utcMs + VIETNAM_OFFSET_MS);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  ) {
    return null;
  }

  return date.toISOString();
}

export type PayosErrorCode =
  | "not_configured"
  | "timeout"
  | "network"
  | "http"
  | "payos_error"
  | "invalid_response";

export type PayosApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: PayosErrorCode; error: string };

const payosEnvelopeSchema = z.object({
  code: z.string(),
  desc: z.string().optional(),
  success: z.boolean().optional(),
  data: z.unknown(),
});

const payosPaymentLinkDataSchema = z.object({
  paymentLinkId: z.string().min(1),
  checkoutUrl: z.url(),
  qrCode: z.string().min(1),
});

const payosCancelDataSchema = z.object({
  status: z.string().optional(),
});

export type PayosPaymentLinkData = z.infer<typeof payosPaymentLinkDataSchema>;

type PayosRequestOptions<T> = {
  path: string;
  method: "POST";
  body?: unknown;
  schema: z.ZodType<T>;
};

async function payosRequest<T>(
  options: PayosRequestOptions<T>,
): Promise<PayosApiResult<T>> {
  const config = payosConfig();
  if (!config) {
    return {
      ok: false,
      code: "not_configured",
      error: PAYOS_NOT_CONFIGURED_MESSAGE,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PAYOS_TIMEOUT_MS);

  try {
    const response = await fetch(`${PAYOS_API_BASE_URL}${options.path}`, {
      method: options.method,
      headers: {
        "content-type": "application/json",
        "x-client-id": config.clientId,
        "x-api-key": config.apiKey,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
      cache: "no-store",
    });

    let raw: unknown;
    try {
      raw = await response.json();
    } catch {
      if (controller.signal.aborted) {
        return {
          ok: false,
          code: "timeout",
          error: PAYOS_TIMEOUT_MESSAGE,
        };
      }
      return {
        ok: false,
        code: "invalid_response",
        error: PAYOS_INVALID_RESPONSE_MESSAGE,
      };
    }

    const envelope = payosEnvelopeSchema.safeParse(raw);
    if (!envelope.success) {
      return {
        ok: false,
        code: "invalid_response",
        error: PAYOS_INVALID_RESPONSE_MESSAGE,
      };
    }

    if (
      !response.ok ||
      envelope.data.code !== "00" ||
      envelope.data.success === false
    ) {
      return {
        ok: false,
        code: envelope.data.code === "00" ? "http" : "payos_error",
        error: PAYOS_RESPONSE_ERROR_MESSAGE,
      };
    }

    const parsed = options.schema.safeParse(envelope.data.data);
    if (!parsed.success) {
      return {
        ok: false,
        code: "invalid_response",
        error: PAYOS_INVALID_RESPONSE_MESSAGE,
      };
    }

    return { ok: true, data: parsed.data };
  } catch (error) {
    if (
      controller.signal.aborted ||
      (error instanceof Error && error.name === "TimeoutError")
    ) {
      return {
        ok: false,
        code: "timeout",
        error: PAYOS_TIMEOUT_MESSAGE,
      };
    }
    return {
      ok: false,
      code: "network",
      error: PAYOS_CONNECTION_ERROR_MESSAGE,
    };
  } finally {
    clearTimeout(timer);
  }
}

export type CreatePayosPaymentLinkInput = PaymentLinkSignatureInput & {
  expiredAt: number;
};

export async function createPayosPaymentLink(
  input: CreatePayosPaymentLinkInput,
): Promise<PayosApiResult<PayosPaymentLinkData>> {
  const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim();
  if (!checksumKey) {
    return {
      ok: false,
      code: "not_configured",
      error: PAYOS_NOT_CONFIGURED_MESSAGE,
    };
  }

  const signature = signPaymentLinkInput(input, checksumKey);

  return payosRequest({
    path: "/v2/payment-requests",
    method: "POST",
    body: { ...input, signature },
    schema: payosPaymentLinkDataSchema,
  });
}

export async function cancelPayosPaymentLink(
  paymentLinkId: string,
  cancellationReason = "Khách đổi cách thanh toán",
): Promise<PayosApiResult<{ status?: string }>> {
  const id = paymentLinkId.trim();
  if (!id) {
    return {
      ok: false,
      code: "invalid_response",
      error: PAYOS_INVALID_RESPONSE_MESSAGE,
    };
  }

  return payosRequest({
    path: `/v2/payment-requests/${encodeURIComponent(id)}/cancel`,
    method: "POST",
    body: { cancellationReason },
    schema: payosCancelDataSchema,
  });
}

const PAYMENT_ORDER_COLUMNS =
  "id, code, payment_method, status, total, expires_at, payment_code, payment_link_id, checkout_url, qr_code";

const paymentOrderRowSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  payment_method: z.enum(["chuyen_khoan", "cod"]),
  status: orderStatusSchema,
  total: z.number().int().min(0),
  expires_at: z.string().min(1).nullable(),
  payment_code: z.number().int().positive(),
  payment_link_id: z.string().nullable(),
  checkout_url: z.string().nullable(),
  qr_code: z.string().nullable(),
});

type PaymentOrderRow = z.infer<typeof paymentOrderRowSchema>;

type StoredPaymentLinkRow = PaymentOrderRow & {
  expires_at: string;
  payment_link_id: string;
  checkout_url: string;
  qr_code: string;
};

function hasStoredPaymentLink(
  row: PaymentOrderRow,
): row is StoredPaymentLinkRow {
  return Boolean(
    row.expires_at &&
      row.payment_link_id &&
      row.checkout_url &&
      row.qr_code,
  );
}

export type PaymentLink = {
  orderId: string;
  orderCode: string;
  paymentCode: number;
  amount: number;
  description: string;
  paymentLinkId: string;
  checkoutUrl: string;
  qrCode: string;
  expiresAt: string;
  reused: boolean;
};

export type PaymentLinkErrorCode =
  | PayosErrorCode
  | "invalid_order"
  | "not_found"
  | "load_failed"
  | "not_payable"
  | "expired"
  | "description_too_long"
  | "save_failed";

export type PaymentLinkResult =
  | { ok: true; link: PaymentLink }
  | { ok: false; code: PaymentLinkErrorCode; error: string };

function buildPaymentLink(
  row: StoredPaymentLinkRow,
  reused: boolean,
): PaymentLink {
  return {
    orderId: row.id,
    orderCode: row.code,
    paymentCode: row.payment_code,
    amount: row.total,
    description: `${PAYOS_DESCRIPTION_PREFIX}${row.payment_code}`,
    paymentLinkId: row.payment_link_id,
    checkoutUrl: row.checkout_url,
    qrCode: row.qr_code,
    expiresAt: new Date(row.expires_at).toISOString(),
    reused,
  };
}

function checkPayable(
  row: PaymentOrderRow,
  nowMs: number,
):
  | { ok: true; expiresAt: string }
  | { ok: false; code: "not_payable" | "expired"; error: string } {
  if (row.payment_method !== "chuyen_khoan" || row.status !== "cho_thanh_toan") {
    return {
      ok: false,
      code: "not_payable",
      error: PAYOS_ORDER_NOT_PAYABLE_MESSAGE,
    };
  }

  if (!row.expires_at) {
    return {
      ok: false,
      code: "expired",
      error: PAYOS_ORDER_EXPIRED_MESSAGE,
    };
  }

  const expiresMs = Date.parse(row.expires_at);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    return {
      ok: false,
      code: "expired",
      error: PAYOS_ORDER_EXPIRED_MESSAGE,
    };
  }

  return { ok: true, expiresAt: new Date(expiresMs).toISOString() };
}

export function secondsUntil(iso: string): number {
  return Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 1000));
}

function paymentSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || PAYOS_SITE_URL_DEFAULT;
  return raw.replace(/\/+$/, "");
}

async function loadPaymentOrder(
  service: AuthClient,
  orderId: string,
): Promise<
  | { ok: true; row: PaymentOrderRow | null }
  | { ok: false; result: PaymentLinkResult }
> {
  const { data, error } = await service
    .from("orders")
    .select(PAYMENT_ORDER_COLUMNS)
    .eq("id", orderId)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "load_failed",
        error: PAYOS_LOAD_ORDER_ERROR_MESSAGE,
      },
    };
  }

  if (!data) return { ok: true, row: null };

  const parsed = paymentOrderRowSchema.safeParse(data);
  if (!parsed.success) {
    return {
      ok: false,
      result: {
        ok: false,
        code: "load_failed",
        error: PAYOS_LOAD_ORDER_ERROR_MESSAGE,
      },
    };
  }

  return { ok: true, row: parsed.data };
}

async function getOrCreatePaymentLinkInner(
  rawOrderId: string,
): Promise<PaymentLinkResult> {
  const parsedId = z.uuid().safeParse(rawOrderId);
  if (!parsedId.success) {
    return {
      ok: false,
      code: "invalid_order",
      error: PAYOS_ORDER_INVALID_MESSAGE,
    };
  }

  if (!isPayosConfigured()) {
    return {
      ok: false,
      code: "not_configured",
      error: PAYOS_NOT_CONFIGURED_MESSAGE,
    };
  }

  let service: AuthClient;
  try {
    service = createServiceSupabaseClient();
  } catch {
    return {
      ok: false,
      code: "not_configured",
      error: PAYOS_NOT_CONFIGURED_MESSAGE,
    };
  }

  const orderId = parsedId.data;
  const loaded = await loadPaymentOrder(service, orderId);
  if (!loaded.ok) return loaded.result;
  if (!loaded.row) {
    return {
      ok: false,
      code: "not_found",
      error: PAYOS_ORDER_NOT_FOUND_MESSAGE,
    };
  }

  const row = loaded.row;
  const payable = checkPayable(row, Date.now());
  if (!payable.ok) return payable;

  if (hasStoredPaymentLink(row)) {
    return { ok: true, link: buildPaymentLink(row, true) };
  }

  const description = `${PAYOS_DESCRIPTION_PREFIX}${row.payment_code}`;
  if (description.length > PAYOS_DESCRIPTION_MAX_LENGTH) {
    return {
      ok: false,
      code: "description_too_long",
      error: PAYOS_DESCRIPTION_TOO_LONG_MESSAGE,
    };
  }

  // Khách quét mã ngay trên web, không qua trang payOS; hai địa chỉ này payOS bắt phải có.
  const returnUrl = `${paymentSiteUrl()}/thanh-toan/${row.id}`;
  const cancelUrl = returnUrl;
  const expiredAt = Math.floor(Date.parse(payable.expiresAt) / 1000);

  const created = await createPayosPaymentLink({
    amount: row.total,
    cancelUrl,
    description,
    orderCode: row.payment_code,
    returnUrl,
    expiredAt,
  });

  if (!created.ok) {
    // payOS từ chối mã đơn trùng khi server khác vừa tạo link: dùng link đó.
    const other = await loadPaymentOrder(service, orderId);
    if (
      other.ok &&
      other.row &&
      checkPayable(other.row, Date.now()).ok &&
      hasStoredPaymentLink(other.row)
    ) {
      return { ok: true, link: buildPaymentLink(other.row, true) };
    }
    return { ok: false, code: created.code, error: created.error };
  }

  const { data: updatedData, error: updateError } = await service
    .from("orders")
    .update({
      payment_link_id: created.data.paymentLinkId,
      checkout_url: created.data.checkoutUrl,
      qr_code: created.data.qrCode,
    })
    .eq("id", orderId)
    .eq("status", "cho_thanh_toan")
    .eq("payment_method", "chuyen_khoan")
    .is("payment_link_id", null)
    .select(PAYMENT_ORDER_COLUMNS)
    .maybeSingle();

  if (updateError) {
    return {
      ok: false,
      code: "save_failed",
      error: PAYOS_SAVE_LINK_ERROR_MESSAGE,
    };
  }

  if (updatedData) {
    const parsedUpdated = paymentOrderRowSchema.safeParse(updatedData);
    if (parsedUpdated.success && hasStoredPaymentLink(parsedUpdated.data)) {
      return {
        ok: true,
        link: buildPaymentLink(parsedUpdated.data, false),
      };
    }
    return {
      ok: false,
      code: "save_failed",
      error: PAYOS_SAVE_LINK_ERROR_MESSAGE,
    };
  }

  // Yêu cầu khác đã lưu link trước hoặc đơn vừa đổi trạng thái: đọc lại rồi quyết định.
  const latest = await loadPaymentOrder(service, orderId);
  if (!latest.ok) return latest.result;
  if (!latest.row) {
    return {
      ok: false,
      code: "not_found",
      error: PAYOS_ORDER_NOT_FOUND_MESSAGE,
    };
  }

  const latestPayable = checkPayable(latest.row, Date.now());
  if (!latestPayable.ok) return latestPayable;

  if (hasStoredPaymentLink(latest.row)) {
    return { ok: true, link: buildPaymentLink(latest.row, true) };
  }

  return {
    ok: false,
    code: "save_failed",
    error: PAYOS_SAVE_LINK_ERROR_MESSAGE,
  };
}

const inFlightPaymentLinks = new Map<string, Promise<PaymentLinkResult>>();

/**
 * Lấy link payOS đã lưu, nếu chưa có thì tạo mới. Hai yêu cầu cùng lúc cho một
 * đơn dùng chung một promise; nhiều server cùng chạy vẫn chỉ một bản ghi thắng
 * nhờ cập nhật điều kiện payment_link_id is null.
 */
export function getOrCreatePaymentLink(
  orderId: string,
): Promise<PaymentLinkResult> {
  const existing = inFlightPaymentLinks.get(orderId);
  if (existing) return existing;

  const task = getOrCreatePaymentLinkInner(orderId).finally(() => {
    if (inFlightPaymentLinks.get(orderId) === task) {
      inFlightPaymentLinks.delete(orderId);
    }
  });
  inFlightPaymentLinks.set(orderId, task);
  return task;
}
