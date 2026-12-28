import { z } from "zod";
import {
  getAdminDisplayName,
  requireAdminAccess,
  type PaymentMethod,
} from "./admin";
import { sanitizeSearchTerm } from "./admin-products";
import { normalizePhone } from "./checkout";
import {
  ORDER_DETAIL_LOAD_ERROR_MESSAGE,
  ORDER_LOAD_ERROR_MESSAGE,
  ORDER_NOT_FOUND_MESSAGE,
  ORDER_STATUS_VALUES,
  orderStatusSchema,
  type OrderStatus,
} from "./order-status";
import type { Delivery } from "./shipping";
import { ACTOR_MISSING_LABEL, ACTOR_SYSTEM_LABEL } from "./stock";
import type { AuthClient } from "./supabase/server";

export const ORDER_LIST_PAGE_SIZE = 20;
export const ORDER_STATUS_FILTER_VALUES = [
  "all",
  ...ORDER_STATUS_VALUES,
] as const;

export const orderListQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z.enum(ORDER_STATUS_FILTER_VALUES).catch("all"),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

export function parseOrderListQuery(rawQuery: {
  q?: unknown;
  status?: unknown;
  page?: unknown;
}): OrderListQuery {
  return orderListQuerySchema.parse(rawQuery);
}

export function orderListHref(
  query: OrderListQuery,
  overrides: Partial<OrderListQuery> = {},
): string {
  const merged = { ...query, ...overrides };
  const params = new URLSearchParams();

  if (merged.q) params.set("q", merged.q);
  if (merged.status !== "all") params.set("trang-thai", merged.status);
  if (merged.page > 1) params.set("trang", String(merged.page));

  const search = params.toString();
  return search ? `/admin/don-hang?${search}` : "/admin/don-hang";
}

/** Tìm mã đơn, hoặc số điện thoại (bỏ dấu cách, chấm, +84 trước khi so). */
export function buildOrderSearchConditions(rawQ: string): string[] {
  const safeTerm = sanitizeSearchTerm(rawQ);
  if (!safeTerm) return [];

  const conditions = [`code.ilike.%${safeTerm}%`];
  const phoneTerm = normalizePhone(rawQ.trim());
  if (/^0\d{3,10}$/.test(phoneTerm)) {
    conditions.push(`recipient_phone.ilike.%${phoneTerm}%`);
  }

  return conditions;
}

const deliverySchema = z.enum(["tai_tiem", "hcm", "tinh_khac"]);

const adminOrderListRowSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  created_at: z.string().min(1),
  payment_method: z.enum(["chuyen_khoan", "cod"]),
  status: orderStatusSchema,
  total: z.number().int().min(0),
  recipient_name: z.string().nullable(),
  recipient_phone: z.string().nullable(),
  delivery: deliverySchema.nullable(),
  is_demo: z.boolean(),
});

export type AdminOrderListItem = {
  id: string;
  code: string;
  createdAt: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  total: number;
  recipientName: string | null;
  recipientPhone: string | null;
  delivery: Delivery | null;
  isDemo: boolean;
};

export type AdminOrderListResult =
  | {
      ok: true;
      items: AdminOrderListItem[];
      total: number;
      page: number;
      totalPages: number;
      query: OrderListQuery;
    }
  | { ok: false; error: string; query: OrderListQuery };

/**
 * Kiểm vai trò trước khi tạo service client. Lọc trạng thái, tìm mã đơn/số điện
 * thoại và phân trang đều chạy ở server bằng range/count của PostgREST.
 */
export async function listAdminOrders(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawQuery: { q?: unknown; status?: unknown; page?: unknown },
): Promise<AdminOrderListResult> {
  await requireAdminAccess(supabase);

  const query = parseOrderListQuery(rawQuery);
  const service = getServiceClient();
  const from = (query.page - 1) * ORDER_LIST_PAGE_SIZE;
  const to = from + ORDER_LIST_PAGE_SIZE - 1;

  let builder = service
    .from("orders")
    .select(
      "id, code, created_at, payment_method, status, total, recipient_name, recipient_phone, delivery, is_demo",
      { count: "exact" },
    );

  if (query.status !== "all") {
    builder = builder.eq("status", query.status);
  }

  const conditions = buildOrderSearchConditions(query.q);
  if (conditions.length > 0) {
    builder = builder.or(conditions.join(","));
  }

  const { data, error, count } = await builder
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  // Trang vượt quá trang cuối: quay về trang 1.
  if (error?.code === "PGRST103" && query.page > 1) {
    return listAdminOrders(supabase, getServiceClient, {
      ...rawQuery,
      page: 1,
    });
  }

  if (error) {
    return { ok: false, error: ORDER_LOAD_ERROR_MESSAGE, query };
  }

  const parsed = z.array(adminOrderListRowSchema).safeParse(data ?? []);
  if (!parsed.success) {
    return { ok: false, error: ORDER_LOAD_ERROR_MESSAGE, query };
  }

  const total = count ?? 0;
  const items: AdminOrderListItem[] = parsed.data.map((row) => ({
    id: row.id,
    code: row.code,
    createdAt: row.created_at,
    paymentMethod: row.payment_method,
    status: row.status,
    total: row.total,
    recipientName: row.recipient_name,
    recipientPhone: row.recipient_phone,
    delivery: row.delivery,
    isDemo: row.is_demo,
  }));

  return {
    ok: true,
    items,
    total,
    page: query.page,
    totalPages: Math.max(1, Math.ceil(total / ORDER_LIST_PAGE_SIZE)),
    query,
  };
}

const orderDetailRowSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  created_at: z.string().min(1),
  payment_method: z.enum(["chuyen_khoan", "cod"]),
  status: orderStatusSchema,
  total: z.number().int().min(0),
  shipping_fee: z.number().int().min(0),
  recipient_name: z.string().nullable(),
  recipient_phone: z.string().nullable(),
  delivery: deliverySchema.nullable(),
  is_demo: z.boolean(),
  address: z.string().nullable(),
  note: z.string().nullable(),
});

const orderItemRowSchema = z.object({
  id: z.uuid(),
  product_name: z.string(),
  variant_name: z.string(),
  sku: z.string(),
  unit_price: z.number().int().min(0),
  quantity: z.number().int().min(1),
  line_total: z.number().int().min(0),
});

const orderEventRowSchema = z.object({
  id: z.number().int(),
  from_status: orderStatusSchema,
  to_status: orderStatusSchema,
  note: z.string().nullable(),
  created_by: z.uuid().nullable(),
  is_system: z.boolean(),
  created_at: z.string().min(1),
});

const orderPaymentRowSchema = z.object({
  id: z.number().int(),
  reference: z.string().min(1),
  amount: z.number().int().min(0),
  paid_at: z.string().min(1),
  created_at: z.string().min(1),
});

export type AdminOrderItem = {
  id: string;
  productName: string;
  variantName: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type AdminOrderEvent = {
  id: number;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  note: string | null;
  actorName: string;
  createdAt: string;
};

export type AdminOrderPayment = {
  id: number;
  reference: string;
  amount: number;
  paidAt: string;
  createdAt: string;
};

export type AdminOrderPaymentWarning = "short" | "over" | "multiple";

export type AdminOrderPaymentSummary = {
  received: number;
  total: number;
  shortfall: number;
  overpaid: number;
  count: number;
  warnings: AdminOrderPaymentWarning[];
};

/** So tổng đã nhận với tổng đơn; cảnh báo thiếu, thừa hoặc nhận nhiều lần. */
export function summarizeOrderPayments(
  payments: { amount: number }[],
  total: number,
): AdminOrderPaymentSummary {
  const received = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const shortfall = Math.max(total - received, 0);
  const overpaid = Math.max(received - total, 0);
  const warnings: AdminOrderPaymentWarning[] = [];

  if (shortfall > 0) warnings.push("short");
  if (overpaid > 0) warnings.push("over");
  if (payments.length > 1) warnings.push("multiple");

  return {
    received,
    total,
    shortfall,
    overpaid,
    count: payments.length,
    warnings,
  };
}

export type AdminOrderDetail = {
  id: string;
  code: string;
  createdAt: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  total: number;
  shippingFee: number;
  subtotal: number;
  recipientName: string | null;
  recipientPhone: string | null;
  delivery: Delivery | null;
  isDemo: boolean;
  address: string | null;
  note: string | null;
  items: AdminOrderItem[];
  events: AdminOrderEvent[];
  payments: AdminOrderPayment[];
  paymentSummary: AdminOrderPaymentSummary;
};

export type AdminOrderDetailResult =
  | { ok: true; order: AdminOrderDetail }
  | { ok: false; notFound: boolean; error: string };

async function resolveOrderActorNames(
  service: AuthClient,
  ids: string[],
): Promise<Map<string, string>> {
  // shortcut: tra tên người đổi từng tài khoản trong một đơn; sửa khi cần tra cứu hàng loạt hoặc lưu sẵn tên người làm.
  const names = new Map<string, string>();

  await Promise.all(
    ids.map(async (id) => {
      try {
        const { data, error } = await service.auth.admin.getUserById(id);
        if (error || !data.user) return;
        names.set(id, getAdminDisplayName(data.user));
      } catch {
        // Không lấy được tên thì hiển thị nhãn tài khoản đã xóa.
      }
    }),
  );

  return names;
}

/** Kiểm vai trò trước khi tạo service client rồi đọc đơn, món và lịch sử đổi trạng thái. */
export async function getAdminOrderDetail(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawOrderId: string,
): Promise<AdminOrderDetailResult> {
  await requireAdminAccess(supabase);

  const idCheck = z.uuid().safeParse(rawOrderId);
  if (!idCheck.success) {
    return { ok: false, notFound: true, error: ORDER_NOT_FOUND_MESSAGE };
  }

  const service = getServiceClient();
  const orderId = idCheck.data;
  const [orderRes, itemsRes, eventsRes, paymentsRes] = await Promise.all([
    service
      .from("orders")
      .select(
        "id, code, created_at, payment_method, status, total, shipping_fee, recipient_name, recipient_phone, delivery, address, note, is_demo",
      )
      .eq("id", orderId)
      .maybeSingle(),
    service
      .from("order_items")
      .select(
        "id, product_name, variant_name, sku, unit_price, quantity, line_total",
      )
      .eq("order_id", orderId)
      .order("product_name", { ascending: true })
      .order("id", { ascending: true }),
    service
      .from("order_events")
      .select("id, from_status, to_status, note, created_by, is_system, created_at")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
    service
      .from("payments")
      .select("id, reference, amount, paid_at, created_at")
      .eq("order_id", orderId)
      .order("paid_at", { ascending: true })
      .order("id", { ascending: true }),
  ]);

  if (
    orderRes.error ||
    itemsRes.error ||
    eventsRes.error ||
    paymentsRes.error
  ) {
    return {
      ok: false,
      notFound: false,
      error: ORDER_DETAIL_LOAD_ERROR_MESSAGE,
    };
  }

  if (!orderRes.data) {
    return { ok: false, notFound: true, error: ORDER_NOT_FOUND_MESSAGE };
  }

  const parsedOrder = orderDetailRowSchema.safeParse(orderRes.data);
  const parsedItems = z.array(orderItemRowSchema).safeParse(itemsRes.data ?? []);
  const parsedEvents = z
    .array(orderEventRowSchema)
    .safeParse(eventsRes.data ?? []);
  const parsedPayments = z
    .array(orderPaymentRowSchema)
    .safeParse(paymentsRes.data ?? []);

  if (
    !parsedOrder.success ||
    !parsedItems.success ||
    !parsedEvents.success ||
    !parsedPayments.success
  ) {
    return {
      ok: false,
      notFound: false,
      error: ORDER_DETAIL_LOAD_ERROR_MESSAGE,
    };
  }

  const actorIds = [
    ...new Set(
      parsedEvents.data
        .map((event) => event.created_by)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const actorNames = await resolveOrderActorNames(service, actorIds);

  const items: AdminOrderItem[] = parsedItems.data.map((row) => ({
    id: row.id,
    productName: row.product_name,
    variantName: row.variant_name,
    sku: row.sku,
    unitPrice: row.unit_price,
    quantity: row.quantity,
    lineTotal: row.line_total,
  }));
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const events: AdminOrderEvent[] = parsedEvents.data.map((row) => ({
    id: row.id,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    note: row.note,
    actorName: row.is_system
      ? ACTOR_SYSTEM_LABEL
      : row.created_by
        ? (actorNames.get(row.created_by) ?? ACTOR_MISSING_LABEL)
        : ACTOR_MISSING_LABEL,
    createdAt: row.created_at,
  }));
  const payments: AdminOrderPayment[] = parsedPayments.data.map((row) => ({
    id: row.id,
    reference: row.reference,
    amount: row.amount,
    paidAt: row.paid_at,
    createdAt: row.created_at,
  }));
  const row = parsedOrder.data;
  const paymentSummary = summarizeOrderPayments(payments, row.total);

  return {
    ok: true,
    order: {
      id: row.id,
      code: row.code,
      createdAt: row.created_at,
      paymentMethod: row.payment_method,
      status: row.status,
      total: row.total,
      shippingFee: row.shipping_fee,
      subtotal,
      recipientName: row.recipient_name,
      recipientPhone: row.recipient_phone,
      delivery: row.delivery,
      isDemo: row.is_demo,
      address: row.address,
      note: row.note,
      items,
      events,
      payments,
      paymentSummary,
    },
  };
}
