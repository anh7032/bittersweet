import { randomUUID } from "node:crypto";
import { z } from "zod";
import { checkMediaFile } from "./media";
import {
  isReturnWindowOpen,
  KEN_SAO_SLUG,
  refundMethodSchema,
  remainingReturnQuantities,
  RETURN_MAX_PHOTOS,
  RETURN_MAX_PHOTO_BYTES,
  RETURN_PHOTO_BUCKET,
  RETURN_PHOTO_EMPTY_MESSAGE,
  RETURN_PHOTO_TOTAL_MESSAGE,
  RETURN_PHOTO_TYPE_MESSAGE,
  RETURN_PHOTO_UPLOAD_ERROR_MESSAGE,
  RETURN_PHOTO_COUNT_MESSAGE,
  returnReasonSchema,
  returnStatusSchema,
  type RefundMethod,
  type ReturnReason,
  type ReturnStatus,
} from "./returns";
import { orderStatusSchema } from "./order-status";
import type { AuthClient } from "./supabase/server";

const returnRequestSummaryRowSchema = z.object({
  id: z.uuid(),
  status: returnStatusSchema,
  reason: returnReasonSchema,
  description: z.string(),
  created_at: z.string().min(1),
  review_note: z.string().nullable(),
  reviewed_at: z.string().nullable(),
  receive_note: z.string().nullable(),
  received_at: z.string().nullable(),
  refund_amount: z.number().int().min(0).nullable(),
  refund_method: refundMethodSchema.nullable(),
  refunded_at: z.string().nullable(),
});

const returnRequestItemRowSchema = z.object({
  return_request_id: z.uuid(),
  order_item_id: z.uuid(),
  quantity: z.number().int().min(1),
});

export type CustomerReturnRequestItem = {
  orderItemId: string;
  quantity: number;
};

export type CustomerReturnRequest = {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  description: string;
  createdAt: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  receiveNote: string | null;
  receivedAt: string | null;
  refundAmount: number | null;
  refundMethod: RefundMethod | null;
  refundedAt: string | null;
  items: CustomerReturnRequestItem[];
};

export type CustomerReturnItem = {
  id: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
  remainingQuantity: number;
  isKenSao: boolean;
};

export type CustomerReturnPageData = {
  order: {
    id: string;
    code: string;
    status: z.infer<typeof orderStatusSchema>;
    completedAt: string | null;
    windowOpen: boolean;
  };
  items: CustomerReturnItem[];
  requests: CustomerReturnRequest[];
};

/** Đọc dữ liệu trang khách gửi yêu cầu đổi trả; không trả số điện thoại hay địa chỉ. */
export async function loadCustomerReturnPage(
  service: AuthClient,
  rawOrderId: string,
): Promise<CustomerReturnPageData | null> {
  const idCheck = z.uuid().safeParse(rawOrderId);
  if (!idCheck.success) return null;
  const orderId = idCheck.data;

  const [orderRes, itemsRes, completedRes, requestsRes] = await Promise.all([
    service
      .from("orders")
      .select("id, code, status")
      .eq("id", orderId)
      .maybeSingle(),
    service
      .from("order_items")
      .select(
        "id, variant_id, product_name, variant_name, unit_price, quantity",
      )
      .eq("order_id", orderId)
      .order("product_name", { ascending: true })
      .order("id", { ascending: true }),
    service
      .from("order_events")
      .select("created_at")
      .eq("order_id", orderId)
      .eq("to_status", "hoan_tat")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    service
      .from("return_requests")
      .select(
        "id, status, reason, description, created_at, review_note, reviewed_at, receive_note, received_at, refund_amount, refund_method, refunded_at",
      )
      .eq("order_id", orderId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
  ]);

  if (orderRes.error) {
    throw new Error("Không đọc được đơn hàng", { cause: orderRes.error });
  }
  if (!orderRes.data) return null;
  if (itemsRes.error || completedRes.error || requestsRes.error) {
    throw new Error("Không đọc được yêu cầu đổi trả", {
      cause: itemsRes.error ?? completedRes.error ?? requestsRes.error,
    });
  }

  const parsedOrder = z
    .object({
      id: z.uuid(),
      code: z.string().min(1),
      status: orderStatusSchema,
    })
    .parse(orderRes.data);
  const orderItems = z
    .array(
      z.object({
        id: z.uuid(),
        variant_id: z.uuid(),
        product_name: z.string(),
        variant_name: z.string(),
        unit_price: z.number().int().min(0),
        quantity: z.number().int().min(1),
      }),
    )
    .parse(itemsRes.data ?? []);
  const parsedRequests = z
    .array(returnRequestSummaryRowSchema)
    .parse(requestsRes.data ?? []);
  const completedAt = completedRes.data
    ? z.object({ created_at: z.string().min(1) }).parse(completedRes.data)
        .created_at
    : null;

  const requestIds = parsedRequests.map((row) => row.id);
  const [returnItemsRes, variantsRes] = await Promise.all([
    requestIds.length > 0
      ? service
          .from("return_items")
          .select("return_request_id, order_item_id, quantity")
          .in("return_request_id", requestIds)
      : Promise.resolve({ data: [], error: null }),
    service
      .from("variants")
      .select("id, product_id")
      .in("id", [...new Set(orderItems.map((item) => item.variant_id))]),
  ]);

  if (returnItemsRes.error || variantsRes.error) {
    throw new Error("Không đọc được món đổi trả", {
      cause: returnItemsRes.error ?? variantsRes.error,
    });
  }

  const returnItems = z
    .array(returnRequestItemRowSchema)
    .parse(returnItemsRes.data ?? []);
  const variants = z
    .array(z.object({ id: z.uuid(), product_id: z.uuid() }))
    .parse(variantsRes.data ?? []);

  const productIds = [...new Set(variants.map((row) => row.product_id))];
  const productsRes =
    productIds.length > 0
      ? await service
          .from("products")
          .select("id, category_id")
          .in("id", productIds)
      : { data: [], error: null };
  if (productsRes.error) {
    throw new Error("Không đọc được danh mục món", {
      cause: productsRes.error,
    });
  }
  const products = z
    .array(z.object({ id: z.uuid(), category_id: z.uuid() }))
    .parse(productsRes.data ?? []);
  const categoryIds = [...new Set(products.map((row) => row.category_id))];
  const categoriesRes =
    categoryIds.length > 0
      ? await service
          .from("categories")
          .select("id, slug")
          .in("id", categoryIds)
      : { data: [], error: null };
  if (categoriesRes.error) {
    throw new Error("Không đọc được danh mục món", {
      cause: categoriesRes.error,
    });
  }
  const categories = z
    .array(z.object({ id: z.uuid(), slug: z.string() }))
    .parse(categoriesRes.data ?? []);

  const categorySlugById = new Map(
    categories.map((row) => [row.id, row.slug]),
  );
  const categoryByProduct = new Map(
    products.map((row) => [
      row.id,
      categorySlugById.get(row.category_id) ?? null,
    ]),
  );
  const productByVariant = new Map(
    variants.map((row) => [row.id, row.product_id]),
  );
  const kenSaoVariantIds = new Set(
    variants
      .filter((row) => {
        const productId = productByVariant.get(row.id);
        return (
          productId !== undefined &&
          categoryByProduct.get(productId) === KEN_SAO_SLUG
        );
      })
      .map((row) => row.id),
  );

  const requestStatusById = new Map(
    parsedRequests.map((row) => [row.id, row.status]),
  );
  const receivedReturnItems = returnItems
    .filter((row) => {
      const status = requestStatusById.get(row.return_request_id);
      return status === "da_nhan_hang" || status === "da_hoan_tien";
    })
    .map((row) => ({
      orderItemId: row.order_item_id,
      quantity: row.quantity,
    }));
  const remaining = remainingReturnQuantities(
    orderItems.map((item) => ({ id: item.id, quantity: item.quantity })),
    receivedReturnItems,
  );

  const itemsByRequest = new Map<string, CustomerReturnRequestItem[]>();
  for (const row of returnItems) {
    const list = itemsByRequest.get(row.return_request_id) ?? [];
    list.push({ orderItemId: row.order_item_id, quantity: row.quantity });
    itemsByRequest.set(row.return_request_id, list);
  }

  return {
    order: {
      id: parsedOrder.id,
      code: parsedOrder.code,
      status: parsedOrder.status,
      completedAt,
      windowOpen:
        parsedOrder.status === "hoan_tat" &&
        isReturnWindowOpen(completedAt, Date.now()),
    },
    items: orderItems.map((item) => ({
      id: item.id,
      productName: item.product_name,
      variantName: item.variant_name,
      unitPrice: item.unit_price,
      quantity: item.quantity,
      remainingQuantity: remaining[item.id] ?? 0,
      isKenSao: kenSaoVariantIds.has(item.variant_id),
    })),
    requests: parsedRequests.map((row) => ({
      id: row.id,
      status: row.status,
      reason: row.reason,
      description: row.description,
      createdAt: row.created_at,
      reviewNote: row.review_note,
      reviewedAt: row.reviewed_at,
      receiveNote: row.receive_note,
      receivedAt: row.received_at,
      refundAmount: row.refund_amount,
      refundMethod: row.refund_method,
      refundedAt: row.refunded_at,
      items: itemsByRequest.get(row.id) ?? [],
    })),
  };
}

export type UploadReturnPhotosResult =
  | { ok: true; paths: string[] }
  | { ok: false; error: string };

/**
 * Kiểm ảnh bằng byte đầu (dùng lại bộ nhận dạng của lib/media.ts), tổng dung
 * lượng tối đa 4 MB, rồi tải lên bucket riêng tư doi-tra. Lỗi giữa chừng thì
 * xoá các file vừa tải để không còn file mồ côi.
 */
export async function uploadReturnPhotos(
  service: AuthClient,
  rawOrderId: string,
  photos: { bytes: Uint8Array }[],
): Promise<UploadReturnPhotosResult> {
  const idCheck = z.uuid().safeParse(rawOrderId);
  if (!idCheck.success) {
    return { ok: false, error: RETURN_PHOTO_UPLOAD_ERROR_MESSAGE };
  }
  if (photos.length > RETURN_MAX_PHOTOS) {
    return { ok: false, error: RETURN_PHOTO_COUNT_MESSAGE };
  }

  const checked: { bytes: Uint8Array; mime: string; extension: string }[] = [];
  let totalBytes = 0;
  for (const photo of photos) {
    const bytes = photo.bytes;
    if (bytes.length === 0) {
      return { ok: false, error: RETURN_PHOTO_EMPTY_MESSAGE };
    }
    totalBytes += bytes.length;
    if (totalBytes > RETURN_MAX_PHOTO_BYTES) {
      return { ok: false, error: RETURN_PHOTO_TOTAL_MESSAGE };
    }
    const result = checkMediaFile(bytes);
    if (
      !result.ok ||
      result.detected.kind !== "image" ||
      result.detected.extension === "mp3"
    ) {
      return { ok: false, error: RETURN_PHOTO_TYPE_MESSAGE };
    }
    checked.push({
      bytes,
      mime: result.detected.mime,
      extension: result.detected.extension,
    });
  }

  const storage = service.storage.from(RETURN_PHOTO_BUCKET);
  const orderId = idCheck.data;
  const paths: string[] = [];
  for (const photo of checked) {
    const path = `${orderId}/${randomUUID()}.${photo.extension}`;
    const { error } = await storage.upload(path, photo.bytes, {
      contentType: photo.mime,
      upsert: false,
    });
    if (error) {
      if (paths.length > 0) {
        await storage.remove(paths);
      }
      return { ok: false, error: RETURN_PHOTO_UPLOAD_ERROR_MESSAGE };
    }
    paths.push(path);
  }

  return { ok: true, paths };
}

export async function removeReturnPhotos(
  service: AuthClient,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  try {
    await service.storage.from(RETURN_PHOTO_BUCKET).remove(paths);
  } catch {
    // Dọn ảnh thất bại không được che lỗi nghiệp vụ chính trả cho khách.
  }
}
