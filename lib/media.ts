import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireAdminAccess } from "./admin";
import type { AuthClient } from "./supabase/server";

export const MEDIA_BUCKET = "san-pham";
export const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
export const MEDIA_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "audio/mpeg",
] as const;

export const SELF_SHOT_SOURCE = "Ảnh do tiệm tự chụp";
export const SELF_SHOT_AUTHOR = "Bittersweet";
export const SELF_SHOT_LICENSE = "Ảnh do tiệm tự chụp, Bittersweet sở hữu";

export const MEDIA_VARIANT_NOT_FOUND_MESSAGE =
  "Biến thể đã chọn không còn trong sản phẩm này. Tải lại trang rồi chọn lại.";
export const MEDIA_EMPTY_MESSAGE =
  "Chưa chọn file. Hãy chọn ảnh JPEG, PNG, WebP hoặc âm thanh MP3.";
export const MEDIA_TOO_LARGE_MESSAGE =
  "File vượt quá 4 MB. Hãy nén hoặc chọn file nhỏ hơn.";
export const MEDIA_UNSUPPORTED_MESSAGE =
  "Chỉ nhận ảnh JPEG, PNG, WebP hoặc âm thanh MP3. File được kiểm theo nội dung, không theo đuôi file.";
export const MEDIA_UPLOAD_ERROR_MESSAGE =
  "Không tải được file lên kho. Vui lòng thử lại.";
export const MEDIA_SAVE_ERROR_MESSAGE =
  "Không lưu được thông tin ảnh hoặc âm thanh. Vui lòng thử lại.";
export const MEDIA_DELETE_ERROR_MESSAGE =
  "Không xóa được ảnh hoặc âm thanh. Vui lòng thử lại.";
export const MEDIA_MOVE_ERROR_MESSAGE =
  "Không đổi được thứ tự ảnh hoặc âm thanh. Vui lòng thử lại.";
export const MEDIA_LIST_ERROR_MESSAGE =
  "Không tải được ảnh và âm thanh. Vui lòng thử lại.";
export const MEDIA_NOT_FOUND_MESSAGE =
  "Không tìm thấy ảnh hoặc âm thanh của sản phẩm này.";
export const MEDIA_PRODUCT_NOT_FOUND_MESSAGE = "Không tìm thấy sản phẩm.";

export type MediaKind = "image" | "audio";
export type MediaMime = (typeof MEDIA_ALLOWED_MIME_TYPES)[number];
export type MediaExtension = "jpg" | "png" | "webp" | "mp3";

export type DetectedMediaType = {
  kind: MediaKind;
  mime: MediaMime;
  extension: MediaExtension;
};

function startsWith(
  bytes: Uint8Array,
  signature: readonly number[],
  offset = 0,
): boolean {
  if (bytes.length < offset + signature.length) {
    return false;
  }
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) {
      return false;
    }
  }
  return true;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const TEXT_ID3 = [0x49, 0x44, 0x33] as const;

function looksLikeMp3Frame(bytes: Uint8Array): boolean {
  // Khung MP3 có header tối thiểu 4 byte.
  if (bytes.length < 4 || bytes[0] !== 0xff) {
    return false;
  }
  const second = bytes[1];
  // 11 bit đầu của khung MP3 đều bằng 1.
  if ((second & 0xe0) !== 0xe0) {
    return false;
  }
  const version = (second >> 3) & 0x03;
  const layer = (second >> 1) & 0x03;
  // Version 01 và layer 00 là giá trị dành riêng, không phải khung MP3 hợp lệ.
  return version !== 0x01 && layer !== 0x00;
}

/**
 * Nhận dạng file bằng byte đầu, không dùng tên, đuôi hay Content-Type.
 * Trả về null với SVG, HTML, PDF, file văn bản và mọi loại không hỗ trợ.
 */
export function detectMediaType(bytes: Uint8Array): DetectedMediaType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { kind: "image", mime: "image/jpeg", extension: "jpg" };
  }
  if (startsWith(bytes, PNG_SIGNATURE)) {
    return { kind: "image", mime: "image/png", extension: "png" };
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { kind: "image", mime: "image/webp", extension: "webp" };
  }
  // Thẻ ID3 có header 10 byte; file ngắn hơn không thể là MP3 hợp lệ.
  if (
    (startsWith(bytes, TEXT_ID3) && bytes.length >= 10) ||
    looksLikeMp3Frame(bytes)
  ) {
    return { kind: "audio", mime: "audio/mpeg", extension: "mp3" };
  }
  return null;
}

export type MediaFileCheckResult =
  | { ok: true; detected: DetectedMediaType }
  | { ok: false; code: "empty" | "too_large" | "unsupported"; error: string };

export function checkMediaFile(bytes: Uint8Array): MediaFileCheckResult {
  if (bytes.length === 0) {
    return { ok: false, code: "empty", error: MEDIA_EMPTY_MESSAGE };
  }
  if (bytes.length > MAX_MEDIA_BYTES) {
    return { ok: false, code: "too_large", error: MEDIA_TOO_LARGE_MESSAGE };
  }
  const detected = detectMediaType(bytes);
  if (!detected) {
    return {
      ok: false,
      code: "unsupported",
      error: MEDIA_UNSUPPORTED_MESSAGE,
    };
  }
  return { ok: true, detected };
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const mediaMetadataSchema = z.strictObject({
  alt: z
    .string()
    .trim()
    .min(1, "Nhập mô tả (alt) cho ảnh hoặc âm thanh.")
    .max(500, "Mô tả tối đa 500 ký tự."),
  sourceUrl: z
    .string()
    .trim()
    .min(1, "Nhập link nguồn hoặc bấm Ảnh do tiệm tự chụp.")
    .max(500, "Nguồn tối đa 500 ký tự.")
    .refine(
      (value) => value === SELF_SHOT_SOURCE || isHttpUrl(value),
      "Link nguồn phải bắt đầu bằng http:// hoặc https://, hoặc bấm Ảnh do tiệm tự chụp.",
    ),
  author: z
    .string()
    .trim()
    .min(1, "Nhập tác giả.")
    .max(200, "Tác giả tối đa 200 ký tự."),
  license: z
    .string()
    .trim()
    .min(1, "Nhập giấy phép sử dụng.")
    .max(300, "Giấy phép tối đa 300 ký tự."),
});

export type MediaMetadata = z.infer<typeof mediaMetadataSchema>;

export type MediaFormValues = {
  alt: string;
  sourceUrl: string;
  author: string;
  license: string;
};

export type MediaFormField = keyof MediaFormValues | "file";
export type MediaFieldErrors = Partial<Record<MediaFormField, string>>;

export type MediaFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: MediaFieldErrors;
  values?: MediaFormValues;
  /** Tăng mỗi lần tải lên thành công để xóa trắng form. */
  resetKey?: number;
};

export type MediaMutationResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; fieldErrors?: MediaFieldErrors };

export type AdminMediaItem = {
  id: string;
  kind: MediaKind;
  url: string;
  alt: string;
  sourceUrl: string;
  author: string;
  license: string;
  sortOrder: number;
  variantId: string | null;
};

export type AdminMediaListResult =
  | { ok: true; items: AdminMediaItem[] }
  | { ok: false; error: string };

export type MediaMoveDirection = "up" | "down";

export type UploadMediaInput = {
  bytes: Uint8Array;
  metadata: MediaFormValues;
  /** Trống là ảnh chung của sản phẩm. */
  variantId?: string;
};

/** Tên file trên Storage do server tự sinh, không lấy tên người dùng gửi lên. */
export function mediaStoragePath(
  productId: string,
  extension: MediaExtension,
): string {
  return `${productId}/${randomUUID()}.${extension}`;
}

/** Lấy đường dẫn object trong bucket từ URL công khai của Supabase Storage. */
export function mediaPathFromPublicUrl(url: string): string | null {
  const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`;
  const index = url.indexOf(marker);
  if (index === -1) {
    return null;
  }
  const rawPath = url.slice(index + marker.length).split(/[?#]/)[0];
  if (!rawPath) {
    return null;
  }
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return null;
  }
}

export async function uploadAdminMedia(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
  input: UploadMediaInput,
): Promise<MediaMutationResult> {
  await requireAdminAccess(supabase);

  const productCheck = z.uuid().safeParse(rawProductId);
  if (!productCheck.success) {
    return { ok: false, error: "Mã sản phẩm không hợp lệ." };
  }
  const productId = productCheck.data;

  const metadataCheck = mediaMetadataSchema.safeParse(input.metadata);
  const fileCheck = checkMediaFile(input.bytes);

  if (!metadataCheck.success || !fileCheck.ok) {
    const fieldErrors: MediaFieldErrors = {};
    if (!fileCheck.ok) {
      fieldErrors.file = fileCheck.error;
    }
    if (!metadataCheck.success) {
      for (const issue of metadataCheck.error.issues) {
        const key = issue.path[0];
        if (
          (key === "alt" ||
            key === "sourceUrl" ||
            key === "author" ||
            key === "license") &&
          !fieldErrors[key]
        ) {
          fieldErrors[key] = issue.message;
        }
      }
    }
    return {
      ok: false,
      error:
        fieldErrors.file ??
        fieldErrors.alt ??
        fieldErrors.sourceUrl ??
        fieldErrors.author ??
        fieldErrors.license ??
        MEDIA_SAVE_ERROR_MESSAGE,
      fieldErrors,
    };
  }

  const service = getServiceClient();
  const variantId = input.variantId || null;
  if (variantId) {
    const { data: variant, error: variantError } = z.uuid().safeParse(variantId)
      .success
      ? await service
          .from("variants")
          .select("id")
          .eq("id", variantId)
          .eq("product_id", productId)
          .maybeSingle()
      : { data: null, error: null };
    if (variantError || !variant) {
      return { ok: false, error: MEDIA_VARIANT_NOT_FOUND_MESSAGE };
    }
  }

  const detected = fileCheck.detected;
  const path = mediaStoragePath(productId, detected.extension);
  const storage = service.storage.from(MEDIA_BUCKET);

  const { error: uploadError } = await storage.upload(path, input.bytes, {
    contentType: detected.mime,
    upsert: false,
  });
  if (uploadError) {
    return {
      ok: false,
      error: MEDIA_UPLOAD_ERROR_MESSAGE,
      fieldErrors: { file: MEDIA_UPLOAD_ERROR_MESSAGE },
    };
  }

  const publicUrl = storage.getPublicUrl(path).data.publicUrl;

  const { data: lastRow, error: orderError } = await service
    .from("media")
    .select("sort_order")
    .eq("product_id", productId)
    .order("sort_order", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (orderError) {
    await storage.remove([path]);
    return { ok: false, error: MEDIA_SAVE_ERROR_MESSAGE };
  }

  const sortOrder = (lastRow?.sort_order ?? -1) + 1;
  const { data: inserted, error: insertError } = await service
    .from("media")
    .insert({
      product_id: productId,
      variant_id: variantId,
      url: publicUrl,
      kind: detected.kind,
      alt: metadataCheck.data.alt,
      source_url: metadataCheck.data.sourceUrl,
      author: metadataCheck.data.author,
      license: metadataCheck.data.license,
      sort_order: sortOrder,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    // Ghi bảng media lỗi thì dọn file vừa tải để kho không còn file mồ côi.
    await storage.remove([path]);
    if (insertError?.code === "23503") {
      return { ok: false, error: MEDIA_PRODUCT_NOT_FOUND_MESSAGE };
    }
    return { ok: false, error: MEDIA_SAVE_ERROR_MESSAGE };
  }

  return { ok: true, id: inserted.id };
}

export async function listAdminProductMedia(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
): Promise<AdminMediaListResult> {
  await requireAdminAccess(supabase);

  const idCheck = z.uuid().safeParse(rawProductId);
  if (!idCheck.success) {
    return { ok: false, error: MEDIA_LIST_ERROR_MESSAGE };
  }

  const service = getServiceClient();
  const { data, error } = await service
    .from("media")
    .select("id, kind, url, alt, source_url, author, license, sort_order, variant_id")
    .eq("product_id", idCheck.data)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    return { ok: false, error: MEDIA_LIST_ERROR_MESSAGE };
  }

  const items: AdminMediaItem[] = (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind === "audio" ? "audio" : "image",
    url: row.url,
    alt: row.alt,
    sourceUrl: row.source_url,
    author: row.author,
    license: row.license,
    sortOrder: row.sort_order,
    variantId: row.variant_id,
  }));

  return { ok: true, items };
}

export async function deleteAdminMedia(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
  rawMediaId: string,
): Promise<MediaMutationResult> {
  await requireAdminAccess(supabase);

  const productCheck = z.uuid().safeParse(rawProductId);
  const mediaCheck = z.uuid().safeParse(rawMediaId);
  if (!productCheck.success || !mediaCheck.success) {
    return { ok: false, error: "Mã ảnh hoặc âm thanh không hợp lệ." };
  }

  const service = getServiceClient();
  const { data: row, error: rowError } = await service
    .from("media")
    .select("id, url")
    .eq("id", mediaCheck.data)
    .eq("product_id", productCheck.data)
    .maybeSingle();

  if (rowError) {
    return { ok: false, error: MEDIA_DELETE_ERROR_MESSAGE };
  }
  if (!row) {
    return { ok: false, error: MEDIA_NOT_FOUND_MESSAGE };
  }

  const path = mediaPathFromPublicUrl(row.url);
  if (path) {
    const { error: storageError } = await service.storage
      .from(MEDIA_BUCKET)
      .remove([path]);
    if (storageError) {
      return { ok: false, error: MEDIA_DELETE_ERROR_MESSAGE };
    }
  }

  const { error: deleteError } = await service
    .from("media")
    .delete()
    .eq("id", row.id)
    .eq("product_id", productCheck.data);

  if (deleteError) {
    return { ok: false, error: MEDIA_DELETE_ERROR_MESSAGE };
  }

  return { ok: true, id: row.id };
}

export async function moveAdminMedia(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
  rawMediaId: string,
  rawDirection: unknown,
): Promise<MediaMutationResult> {
  await requireAdminAccess(supabase);

  const productCheck = z.uuid().safeParse(rawProductId);
  const mediaCheck = z.uuid().safeParse(rawMediaId);
  const directionCheck = z.enum(["up", "down"]).safeParse(rawDirection);
  if (
    !productCheck.success ||
    !mediaCheck.success ||
    !directionCheck.success
  ) {
    return { ok: false, error: "Yêu cầu đổi thứ tự không hợp lệ." };
  }

  const service = getServiceClient();
  const { data, error } = await service
    .from("media")
    .select("id, sort_order")
    .eq("product_id", productCheck.data)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    return { ok: false, error: MEDIA_MOVE_ERROR_MESSAGE };
  }

  const rows = data ?? [];
  const index = rows.findIndex((row) => row.id === mediaCheck.data);
  if (index === -1) {
    return { ok: false, error: MEDIA_NOT_FOUND_MESSAGE };
  }

  const swapIndex =
    directionCheck.data === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= rows.length) {
    return { ok: true, id: mediaCheck.data };
  }

  const ordered = [...rows];
  [ordered[index], ordered[swapIndex]] = [
    ordered[swapIndex],
    ordered[index],
  ];

  // Đánh lại số thứ tự liên tục để không bị kẹt nếu dữ liệu cũ trùng sort_order.
  // shortcut: cập nhật từng dòng không bọc giao dịch; lỗi giữa chừng có thể lệch thứ tự tạm thời, chuyển sang hàm RPC giao dịch khi cần đổi thứ tự nhiều ảnh một lúc.
  for (let i = 0; i < ordered.length; i += 1) {
    if (ordered[i].sort_order === i) {
      continue;
    }
    const { error: updateError } = await service
      .from("media")
      .update({ sort_order: i })
      .eq("id", ordered[i].id)
      .eq("product_id", productCheck.data);
    if (updateError) {
      return { ok: false, error: MEDIA_MOVE_ERROR_MESSAGE };
    }
  }

  return { ok: true, id: mediaCheck.data };
}
