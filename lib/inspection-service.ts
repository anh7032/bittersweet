import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireAdminAccess } from "./admin";
import {
  INSPECTION_MAX_PHOTOS,
  inspectionResultsSchema,
  parseInspection,
  type InspectionKind,
  type InspectionResults,
  type InspectionValues,
} from "./inspections";
import { checkMediaFile, MEDIA_BUCKET } from "./media";
import type { OrderStatus } from "./order-status";
import type { AuthClient } from "./supabase/server";

type GetService = () => AuthClient;

/** Chỉ kiểm khi đơn đã xác nhận và hàng còn ở tiệm. */
export const INSPECTABLE_STATUSES: readonly OrderStatus[] = [
  "da_xac_nhan",
  "dang_dong_goi",
];

export const INSPECTION_SAVE_ERROR = "Chưa lưu được phiếu kiểm. Thử lại sau ít phút.";
export const INSPECTION_CLOSED_ERROR =
  "Đơn không còn ở bước chuẩn bị hàng nên không lập phiếu được nữa.";
export const INSPECTION_PHOTO_ERROR = `Chỉ nhận tối đa ${INSPECTION_MAX_PHOTOS} ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 4 MB.`;

export type InspectionSheet = {
  id: string;
  kind: InspectionKind;
  productName: string;
  variantName: string;
  serial: string | null;
  results: InspectionResults;
  note: string | null;
  inspectorName: string;
  createdAt: string;
  photos: string[];
};

/** Phiếu theo mã; không chọn cột nào dẫn về đơn hay người mua. */
export async function loadInspection(
  service: AuthClient,
  rawId: string,
): Promise<InspectionSheet | null> {
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return null;

  const { data, error } = await service
    .from("inspections")
    .select(
      "id, kind, product_name, variant_name, serial, results, note, photo_paths, inspector_name, created_at",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw new Error("Không đọc được phiếu kiểm", { cause: error });
  if (!data) return null;

  const storage = service.storage.from(MEDIA_BUCKET);
  return {
    id: data.id,
    kind: data.kind as InspectionKind,
    productName: data.product_name,
    variantName: data.variant_name,
    serial: data.serial,
    results: inspectionResultsSchema.parse(data.results),
    note: data.note,
    inspectorName: data.inspector_name,
    createdAt: data.created_at,
    photos: data.photo_paths.map((path) => storage.getPublicUrl(path).data.publicUrl),
  };
}

export type InspectionSubject = {
  orderItemId: string;
  orderId: string;
  orderCode: string;
  open: boolean;
  productName: string;
  variantName: string;
  serial: string | null;
  categorySlug?: string;
};

/** Món trong đơn sắp được kiểm; tên và seri lấy từ database, không nhận từ form. */
export async function loadInspectionSubject(
  supabase: AuthClient,
  getService: GetService,
  rawOrderItemId: unknown,
): Promise<InspectionSubject | null> {
  await requireAdminAccess(supabase);
  const id = z.uuid().safeParse(rawOrderItemId);
  if (!id.success) return null;

  const { data, error } = await getService()
    .from("order_items")
    .select(
      "id, product_name, variant_name, orders(id, code, status), variants(units(serial), products(categories(slug)))",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (error) throw new Error("Không đọc được món cần kiểm", { cause: error });
  if (!data) return null;

  return {
    orderItemId: data.id,
    orderId: data.orders.id,
    orderCode: data.orders.code,
    open: INSPECTABLE_STATUSES.includes(data.orders.status),
    productName: data.product_name,
    variantName: data.variant_name,
    serial: data.variants.units?.serial ?? null,
    categorySlug: data.variants.products.categories.slug,
  };
}

export type CreateInspectionResult =
  | { ok: true; id: string; orderId: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export async function createInspection(
  supabase: AuthClient,
  getService: GetService,
  orderItemId: unknown,
  values: InspectionValues,
  photos: Uint8Array[],
): Promise<CreateInspectionResult> {
  const { user } = await requireAdminAccess(supabase);
  const parsed = parseInspection(values);
  const files = photos.map(checkMediaFile);
  const photosOk =
    files.length <= INSPECTION_MAX_PHOTOS &&
    files.every((file) => file.ok && file.detected.kind === "image");
  if (!parsed.ok || !photosOk) {
    return {
      ok: false,
      error: "Kiểm tra lại các mục được đánh dấu.",
      fieldErrors: {
        ...(parsed.ok ? {} : parsed.fieldErrors),
        ...(photosOk ? {} : { photos: INSPECTION_PHOTO_ERROR }),
      },
    };
  }

  const subject = await loadInspectionSubject(supabase, getService, orderItemId);
  if (!subject?.open) return { ok: false, error: INSPECTION_CLOSED_ERROR };

  const service = getService();
  const storage = service.storage.from(MEDIA_BUCKET);
  const id = randomUUID();
  const paths: string[] = [];
  const cleanUp = async () => {
    if (paths.length > 0) await storage.remove(paths);
  };

  for (const [index, file] of files.entries()) {
    if (!file.ok) continue;
    const path = `phieu-kiem/${id}/${randomUUID()}.${file.detected.extension}`;
    const { error } = await storage.upload(path, photos[index], {
      contentType: file.detected.mime,
    });
    if (error) {
      await cleanUp();
      return { ok: false, error: INSPECTION_SAVE_ERROR };
    }
    paths.push(path);
  }

  const { error } = await service.from("inspections").insert({
    id,
    order_item_id: subject.orderItemId,
    kind: parsed.data.kind,
    product_name: subject.productName,
    variant_name: subject.variantName,
    serial: subject.serial,
    results: parsed.data.results,
    note: parsed.data.note,
    photo_paths: paths,
    inspector_name: parsed.data.inspectorName,
    created_by: user.id,
  });
  if (error) {
    await cleanUp();
    return { ok: false, error: INSPECTION_SAVE_ERROR };
  }
  return { ok: true, id, orderId: subject.orderId };
}

export type AdminInspectionItem = {
  id: string;
  orderItemId: string;
  orderId: string;
  orderCode: string;
  productName: string;
  variantName: string;
  inspectorName: string;
  createdAt: string;
};

/** Phiếu của một đơn hoặc một phiếu; không lọc thì lấy các phiếu mới nhất. */
export async function listInspections(
  supabase: AuthClient,
  getService: GetService,
  filter: { orderId?: string; id?: string } = {},
): Promise<AdminInspectionItem[]> {
  await requireAdminAccess(supabase);
  let query = getService()
    .from("inspections")
    .select(
      "id, order_item_id, product_name, variant_name, inspector_name, created_at, order_items!inner(orders!inner(id, code))",
    )
    .order("created_at", { ascending: false })
    // shortcut: chỉ hiện 100 phiếu mới nhất, phân trang khi tiệm cần tra phiếu cũ hơn.
    .limit(100);
  if (filter.orderId) query = query.eq("order_items.order_id", filter.orderId);
  if (filter.id) query = query.eq("id", filter.id);

  const { data, error } = await query;
  if (error) throw new Error("Không đọc được danh sách phiếu kiểm", { cause: error });
  return data.map((row) => ({
    id: row.id,
    orderItemId: row.order_item_id,
    orderId: row.order_items.orders.id,
    orderCode: row.order_items.orders.code,
    productName: row.product_name,
    variantName: row.variant_name,
    inspectorName: row.inspector_name,
    createdAt: row.created_at,
  }));
}

export async function deleteInspection(
  supabase: AuthClient,
  getService: GetService,
  rawId: unknown,
): Promise<boolean> {
  await requireAdminAccess(supabase);
  const id = z.uuid().safeParse(rawId);
  if (!id.success) return false;

  const service = getService();
  const { data, error } = await service
    .from("inspections")
    .delete()
    .eq("id", id.data)
    .select("photo_paths")
    .maybeSingle();
  if (error || !data) return false;
  if (data.photo_paths.length > 0) {
    await service.storage.from(MEDIA_BUCKET).remove(data.photo_paths);
  }
  return true;
}
