import { z } from "zod";
import {
  getAdminDisplayName,
  requireAdminAccess,
  type PaymentMethod,
} from "./admin";
import { orderStatusSchema, type OrderStatus } from "./order-status";
import {
  KEN_SAO_SLUG,
  refundMethodSchema,
  RETURN_DETAIL_ERROR_MESSAGE,
  RETURN_LIST_ERROR_MESSAGE,
  RETURN_LIST_PAGE_SIZE,
  RETURN_NOT_FOUND_MESSAGE,
  RETURN_PHOTO_BUCKET,
  RETURN_PHOTO_URL_TTL_SECONDS,
  returnReasonSchema,
  returnStatusSchema,
  RETURN_STATUS_VALUES,
  type RefundMethod,
  type ReturnReason,
  type ReturnStatus,
} from "./returns";
import type { Delivery } from "./shipping";
import { ACTOR_MISSING_LABEL } from "./stock";
import type { AuthClient } from "./supabase/server";

export const RETURN_STATUS_FILTER_VALUES = [
  "all",
  ...RETURN_STATUS_VALUES,
] as const;

export const returnListQuerySchema = z.object({
  status: z.enum(RETURN_STATUS_FILTER_VALUES).catch("all"),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});

export type ReturnListQuery = z.infer<typeof returnListQuerySchema>;

export function parseReturnListQuery(rawQuery: {
  status?: unknown;
  page?: unknown;
}): ReturnListQuery {
  return returnListQuerySchema.parse(rawQuery);
}

export function returnListHref(
  query: ReturnListQuery,
  overrides: Partial<ReturnListQuery> = {},
): string {
  const merged = { ...query, ...overrides };
  const params = new URLSearchParams();
  if (merged.status !== "all") params.set("trang-thai", merged.status);
  if (merged.page > 1) params.set("trang", String(merged.page));
  const search = params.toString();
  return search ? `/admin/doi-tra?${search}` : "/admin/doi-tra";
}

const deliverySchema = z.enum(["tai_tiem", "hcm", "tinh_khac"]);

const returnListRowSchema = z.object({
  id: z.uuid(),
  order_id: z.uuid(),
  status: returnStatusSchema,
  reason: returnReasonSchema,
  created_at: z.string().min(1),
});

const orderBriefRowSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  recipient_name: z.string().nullable(),
  recipient_phone: z.string().nullable(),
});

const returnItemSummaryRowSchema = z.object({
  return_request_id: z.uuid(),
  order_item_id: z.uuid(),
  quantity: z.number().int().min(1),
});

export type AdminReturnListItem = {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  createdAt: string;
  orderId: string;
  orderCode: string;
  recipientName: string | null;
  recipientPhone: string | null;
  itemCount: number;
  totalQuantity: number;
};

export type AdminReturnListResult =
  | {
      ok: true;
      items: AdminReturnListItem[];
      total: number;
      page: number;
      totalPages: number;
      query: ReturnListQuery;
    }
  | { ok: false; error: string; query: ReturnListQuery };

/** Kiểm vai trò trước khi tạo service client; lọc trạng thái và phân trang ở server. */
export async function listAdminReturns(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawQuery: { status?: unknown; page?: unknown },
): Promise<AdminReturnListResult> {
  await requireAdminAccess(supabase);

  const query = parseReturnListQuery(rawQuery);
  const service = getServiceClient();
  const from = (query.page - 1) * RETURN_LIST_PAGE_SIZE;
  const to = from + RETURN_LIST_PAGE_SIZE - 1;

  let builder = service
    .from("return_requests")
    .select("id, order_id, status, reason, created_at", { count: "exact" });
  if (query.status !== "all") {
    builder = builder.eq("status", query.status);
  }

  const { data, error, count } = await builder
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  if (error?.code === "PGRST103" && query.page > 1) {
    return listAdminReturns(supabase, getServiceClient, {
      ...rawQuery,
      page: 1,
    });
  }
  if (error) {
    return { ok: false, error: RETURN_LIST_ERROR_MESSAGE, query };
  }

  const parsed = z.array(returnListRowSchema).safeParse(data ?? []);
  if (!parsed.success) {
    return { ok: false, error: RETURN_LIST_ERROR_MESSAGE, query };
  }

  const rows = parsed.data;
  const orderIds = [...new Set(rows.map((row) => row.order_id))];
  const requestIds = rows.map((row) => row.id);
  const [ordersRes, itemsRes] = await Promise.all([
    orderIds.length > 0
      ? service
          .from("orders")
          .select("id, code, recipient_name, recipient_phone")
          .in("id", orderIds)
      : Promise.resolve({ data: [], error: null }),
    requestIds.length > 0
      ? service
          .from("return_items")
          .select("return_request_id, order_item_id, quantity")
          .in("return_request_id", requestIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (ordersRes.error || itemsRes.error) {
    return { ok: false, error: RETURN_LIST_ERROR_MESSAGE, query };
  }

  const parsedOrders = z
    .array(orderBriefRowSchema)
    .safeParse(ordersRes.data ?? []);
  const parsedItems = z
    .array(returnItemSummaryRowSchema)
    .safeParse(itemsRes.data ?? []);
  if (!parsedOrders.success || !parsedItems.success) {
    return { ok: false, error: RETURN_LIST_ERROR_MESSAGE, query };
  }

  const ordersById = new Map(parsedOrders.data.map((row) => [row.id, row]));
  const statsByRequest = new Map<
    string,
    { itemCount: number; totalQuantity: number }
  >();
  for (const row of parsedItems.data) {
    const stats = statsByRequest.get(row.return_request_id) ?? {
      itemCount: 0,
      totalQuantity: 0,
    };
    stats.itemCount += 1;
    stats.totalQuantity += row.quantity;
    statsByRequest.set(row.return_request_id, stats);
  }

  const items: AdminReturnListItem[] = rows.map((row) => {
    const order = ordersById.get(row.order_id);
    const stats = statsByRequest.get(row.id) ?? {
      itemCount: 0,
      totalQuantity: 0,
    };
    return {
      id: row.id,
      status: row.status,
      reason: row.reason,
      createdAt: row.created_at,
      orderId: row.order_id,
      orderCode: order?.code ?? "Không tìm thấy đơn",
      recipientName: order?.recipient_name ?? null,
      recipientPhone: order?.recipient_phone ?? null,
      itemCount: stats.itemCount,
      totalQuantity: stats.totalQuantity,
    };
  });

  const total = count ?? 0;
  return {
    ok: true,
    items,
    total,
    page: query.page,
    totalPages: Math.max(1, Math.ceil(total / RETURN_LIST_PAGE_SIZE)),
    query,
  };
}

const returnDetailRowSchema = z.object({
  id: z.uuid(),
  order_id: z.uuid(),
  status: returnStatusSchema,
  reason: returnReasonSchema,
  description: z.string(),
  photo_paths: z.array(z.string()),
  created_at: z.string().min(1),
  reviewed_by: z.uuid().nullable(),
  reviewed_at: z.string().nullable(),
  review_note: z.string().nullable(),
  received_by: z.uuid().nullable(),
  received_at: z.string().nullable(),
  receive_note: z.string().nullable(),
  refund_amount: z.number().int().min(0).nullable(),
  refund_method: refundMethodSchema.nullable(),
  refunded_by: z.uuid().nullable(),
  refunded_at: z.string().nullable(),
});

const detailOrderRowSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  status: orderStatusSchema,
  payment_method: z.enum(["chuyen_khoan", "cod"]),
  total: z.number().int().min(0),
  shipping_fee: z.number().int().min(0),
  recipient_name: z.string().nullable(),
  recipient_phone: z.string().nullable(),
  delivery: deliverySchema.nullable(),
  address: z.string().nullable(),
  note: z.string().nullable(),
  created_at: z.string().min(1),
});

const detailReturnItemRowSchema = z.object({
  id: z.uuid(),
  order_item_id: z.uuid(),
  quantity: z.number().int().min(1),
  restock_quantity: z.number().int().min(0).nullable(),
  damaged_quantity: z.number().int().min(0).nullable(),
});

const detailOrderItemRowSchema = z.object({
  id: z.uuid(),
  variant_id: z.uuid(),
  product_name: z.string(),
  variant_name: z.string(),
  sku: z.string(),
  unit_price: z.number().int().min(0),
  quantity: z.number().int().min(1),
  line_total: z.number().int().min(0),
});

export type AdminReturnItem = {
  id: string;
  orderItemId: string;
  productName: string;
  variantName: string;
  sku: string;
  unitPrice: number;
  purchasedQuantity: number;
  quantity: number;
  restockQuantity: number | null;
  damagedQuantity: number | null;
  isKenSao: boolean;
};

export type AdminReturnPhoto = {
  index: number;
  url: string | null;
};

export type AdminReturnDetail = {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  description: string;
  createdAt: string;
  order: {
    id: string;
    code: string;
    status: OrderStatus;
    paymentMethod: PaymentMethod;
    total: number;
    shippingFee: number;
    recipientName: string | null;
    recipientPhone: string | null;
    delivery: Delivery | null;
    address: string | null;
    note: string | null;
    createdAt: string;
  };
  items: AdminReturnItem[];
  photos: AdminReturnPhoto[];
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  receivedAt: string | null;
  receivedBy: string | null;
  receiveNote: string | null;
  refundedAt: string | null;
  refundedBy: string | null;
  refundAmount: number | null;
  refundMethod: RefundMethod | null;
  maxRefundable: number;
  hasKenSao: boolean;
  isDoiY: boolean;
};

export type AdminReturnDetailResult =
  | { ok: true; request: AdminReturnDetail }
  | { ok: false; notFound: boolean; error: string };

async function resolveActorNames(
  service: AuthClient,
  ids: string[],
): Promise<Map<string, string>> {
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

/** Kiểm vai trò trước khi tạo service client rồi đọc yêu cầu, món, ảnh ký ngắn hạn và người xử lý. */
export async function getAdminReturnDetail(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawReturnId: string,
): Promise<AdminReturnDetailResult> {
  await requireAdminAccess(supabase);

  const idCheck = z.uuid().safeParse(rawReturnId);
  if (!idCheck.success) {
    return { ok: false, notFound: true, error: RETURN_NOT_FOUND_MESSAGE };
  }
  const returnId = idCheck.data;
  const service = getServiceClient();

  const { data: requestData, error: requestError } = await service
    .from("return_requests")
    .select(
      "id, order_id, status, reason, description, photo_paths, created_at, reviewed_by, reviewed_at, review_note, received_by, received_at, receive_note, refund_amount, refund_method, refunded_by, refunded_at",
    )
    .eq("id", returnId)
    .maybeSingle();

  if (requestError) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }
  if (!requestData) {
    return { ok: false, notFound: true, error: RETURN_NOT_FOUND_MESSAGE };
  }

  const parsedRequest = returnDetailRowSchema.safeParse(requestData);
  if (!parsedRequest.success) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }
  const row = parsedRequest.data;

  const [orderRes, returnItemsRes, orderItemsRes, refundedRes] = await Promise.all([
    service
      .from("orders")
      .select(
        "id, code, status, payment_method, total, shipping_fee, recipient_name, recipient_phone, delivery, address, note, created_at",
      )
      .eq("id", row.order_id)
      .maybeSingle(),
    service
      .from("return_items")
      .select("id, order_item_id, quantity, restock_quantity, damaged_quantity")
      .eq("return_request_id", returnId)
      .order("id", { ascending: true }),
    service
      .from("order_items")
      .select(
        "id, variant_id, product_name, variant_name, sku, unit_price, quantity, line_total",
      )
      .eq("order_id", row.order_id)
      .order("product_name", { ascending: true })
      .order("id", { ascending: true }),
    service
      .from("return_requests")
      .select("refund_amount, return_items(quantity, order_items(unit_price))")
      .eq("order_id", row.order_id)
      .eq("status", "da_hoan_tien")
      .neq("id", returnId),
  ]);

  if (
    orderRes.error ||
    returnItemsRes.error ||
    orderItemsRes.error ||
    refundedRes.error
  ) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }
  if (!orderRes.data) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }

  const parsedOrder = detailOrderRowSchema.safeParse(orderRes.data);
  const parsedReturnItems = z
    .array(detailReturnItemRowSchema)
    .safeParse(returnItemsRes.data ?? []);
  const parsedOrderItems = z
    .array(detailOrderItemRowSchema)
    .safeParse(orderItemsRes.data ?? []);
  if (
    !parsedOrder.success ||
    !parsedReturnItems.success ||
    !parsedOrderItems.success
  ) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }

  const orderItems = parsedOrderItems.data;
  const orderItemById = new Map(orderItems.map((item) => [item.id, item]));

  const variantIds = [...new Set(orderItems.map((item) => item.variant_id))];
  const variantsRes =
    variantIds.length > 0
      ? await service
          .from("variants")
          .select("id, product_id")
          .in("id", variantIds)
      : { data: [], error: null };
  if (variantsRes.error) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }
  const variants = z
    .array(z.object({ id: z.uuid(), product_id: z.uuid() }))
    .safeParse(variantsRes.data ?? []);
  if (!variants.success) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }

  const productIds = [...new Set(variants.data.map((v) => v.product_id))];
  const productsRes =
    productIds.length > 0
      ? await service
          .from("products")
          .select("id, category_id")
          .in("id", productIds)
      : { data: [], error: null };
  if (productsRes.error) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }
  const products = z
    .array(z.object({ id: z.uuid(), category_id: z.uuid() }))
    .safeParse(productsRes.data ?? []);
  if (!products.success) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }

  const categoryIds = [...new Set(products.data.map((p) => p.category_id))];
  const categoriesRes =
    categoryIds.length > 0
      ? await service
          .from("categories")
          .select("id, slug")
          .in("id", categoryIds)
      : { data: [], error: null };
  if (categoriesRes.error) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }
  const categories = z
    .array(z.object({ id: z.uuid(), slug: z.string() }))
    .safeParse(categoriesRes.data ?? []);
  if (!categories.success) {
    return { ok: false, notFound: false, error: RETURN_DETAIL_ERROR_MESSAGE };
  }

  const slugByCategory = new Map(
    categories.data.map((c) => [c.id, c.slug]),
  );
  const productByVariant = new Map(
    variants.data.map((v) => [v.id, v.product_id]),
  );
  const categoryByProduct = new Map(
    products.data.map((p) => [p.id, p.category_id]),
  );
  const isVariantKenSao = (variantId: string): boolean => {
    const productId = productByVariant.get(variantId);
    if (!productId) return false;
    const categoryId = categoryByProduct.get(productId);
    if (!categoryId) return false;
    return slugByCategory.get(categoryId) === KEN_SAO_SLUG;
  };

  const items: AdminReturnItem[] = [];
  // Giống mark_refunded: phí giao đã hoàn ở yêu cầu trước thì không hoàn lại.
  const shippingRefunded = refundedRes.data.reduce((sum, other) => {
    const value = other.return_items.reduce(
      (total, item) => total + item.quantity * item.order_items.unit_price,
      0,
    );
    return sum + Math.max(0, (other.refund_amount ?? 0) - value);
  }, 0);
  let maxRefundable = Math.max(
    0,
    parsedOrder.data.shipping_fee - shippingRefunded,
  );
  for (const returnItem of parsedReturnItems.data) {
    const orderItem = orderItemById.get(returnItem.order_item_id);
    if (!orderItem) {
      return {
        ok: false,
        notFound: false,
        error: RETURN_DETAIL_ERROR_MESSAGE,
      };
    }
    maxRefundable += returnItem.quantity * orderItem.unit_price;
    items.push({
      id: returnItem.id,
      orderItemId: orderItem.id,
      productName: orderItem.product_name,
      variantName: orderItem.variant_name,
      sku: orderItem.sku,
      unitPrice: orderItem.unit_price,
      purchasedQuantity: orderItem.quantity,
      quantity: returnItem.quantity,
      restockQuantity: returnItem.restock_quantity,
      damagedQuantity: returnItem.damaged_quantity,
      isKenSao: isVariantKenSao(orderItem.variant_id),
    });
  }

  let photoUrls: (string | null)[] = row.photo_paths.map(() => null);
  if (row.photo_paths.length > 0) {
    try {
      const { data, error } = await service.storage
        .from(RETURN_PHOTO_BUCKET)
        .createSignedUrls(row.photo_paths, RETURN_PHOTO_URL_TTL_SECONDS);
      if (!error && data) {
        photoUrls = row.photo_paths.map((path, index) => {
          const found = data.find((entry) => entry.path === path);
          return found?.signedUrl ?? data[index]?.signedUrl ?? null;
        });
      }
    } catch {
      // Không ký được link thì trang vẫn hiện yêu cầu, ghi rõ ảnh chưa mở được.
    }
  }
  const photos: AdminReturnPhoto[] = photoUrls.map((url, index) => ({
    index: index + 1,
    url,
  }));

  const actorIds = [
    ...new Set(
      [row.reviewed_by, row.received_by, row.refunded_by].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  const actorNames = await resolveActorNames(service, actorIds);
  const actorName = (id: string | null): string | null => {
    if (!id) return null;
    return actorNames.get(id) ?? ACTOR_MISSING_LABEL;
  };

  const order = parsedOrder.data;
  return {
    ok: true,
    request: {
      id: row.id,
      status: row.status,
      reason: row.reason,
      description: row.description,
      createdAt: row.created_at,
      order: {
        id: order.id,
        code: order.code,
        status: order.status,
        paymentMethod: order.payment_method,
        total: order.total,
        shippingFee: order.shipping_fee,
        recipientName: order.recipient_name,
        recipientPhone: order.recipient_phone,
        delivery: order.delivery,
        address: order.address,
        note: order.note,
        createdAt: order.created_at,
      },
      items,
      photos,
      reviewedAt: row.reviewed_at,
      reviewedBy: actorName(row.reviewed_by),
      reviewNote: row.review_note,
      receivedAt: row.received_at,
      receivedBy: actorName(row.received_by),
      receiveNote: row.receive_note,
      refundedAt: row.refunded_at,
      refundedBy: actorName(row.refunded_by),
      refundAmount: row.refund_amount,
      refundMethod: row.refund_method,
      maxRefundable,
      hasKenSao: items.some((item) => item.isKenSao),
      isDoiY: row.reason === "doi_y",
    },
  };
}
