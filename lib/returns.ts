import { z } from "zod";
import type { Database } from "./database.types";
import { orderStatusSchema } from "./order-status";
import { SHOP } from "./shop";

export type ReturnStatus = Database["public"]["Enums"]["return_status"];
export type ReturnReason = Database["public"]["Enums"]["return_reason"];
export type RefundMethod = Database["public"]["Enums"]["refund_method"];

export const RETURN_STATUS_VALUES = [
  "cho_duyet",
  "da_duyet",
  "tu_choi",
  "da_nhan_hang",
  "da_hoan_tien",
] as const satisfies readonly ReturnStatus[];

export const RETURN_REASON_VALUES = [
  "loi_ky_thuat",
  "giao_sai",
  "hu_khi_giao",
  "doi_y",
  "khac",
] as const satisfies readonly ReturnReason[];

export const REFUND_METHOD_VALUES = [
  "chuyen_khoan",
  "tien_mat",
] as const satisfies readonly RefundMethod[];

/** Yêu cầu đang mở: chưa từ chối và chưa hoàn tiền xong. */
export const RETURN_OPEN_STATUSES = [
  "cho_duyet",
  "da_duyet",
  "da_nhan_hang",
] as const satisfies readonly ReturnStatus[];

/** Đã nhận lại hàng: tính vào số lượng đã trả, không cho gửi trả vượt. */
export const RETURN_RECEIVED_STATUSES = [
  "da_nhan_hang",
  "da_hoan_tien",
] as const satisfies readonly ReturnStatus[];

export const returnStatusSchema = z.enum(RETURN_STATUS_VALUES);
export const returnReasonSchema = z.enum(
  RETURN_REASON_VALUES,
  "Chọn lý do đổi trả.",
);
export const refundMethodSchema = z.enum(
  REFUND_METHOD_VALUES,
  "Chọn cách hoàn tiền.",
);

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  cho_duyet: "Chờ duyệt",
  da_duyet: "Đã duyệt, chờ nhận hàng",
  tu_choi: "Từ chối",
  da_nhan_hang: "Đã nhận hàng, chờ hoàn tiền",
  da_hoan_tien: "Đã hoàn tiền",
};

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  loi_ky_thuat: "Lỗi kỹ thuật",
  giao_sai: "Giao sai",
  hu_khi_giao: "Hư khi giao",
  doi_y: "Đổi ý",
  khac: "Khác",
};

export const REFUND_METHOD_LABELS: Record<RefundMethod, string> = {
  chuyen_khoan: "Chuyển khoản",
  tien_mat: "Tiền mặt",
};

export type ReturnStatusTone =
  | "pending"
  | "approved"
  | "rejected"
  | "received"
  | "done";

export function returnStatusTone(status: ReturnStatus): ReturnStatusTone {
  switch (status) {
    case "cho_duyet":
      return "pending";
    case "da_duyet":
      return "approved";
    case "tu_choi":
      return "rejected";
    case "da_nhan_hang":
      return "received";
    case "da_hoan_tien":
      return "done";
  }
}

export function isReturnOpen(status: ReturnStatus): boolean {
  return (RETURN_OPEN_STATUSES as readonly ReturnStatus[]).includes(status);
}

export function isReturnReceived(status: ReturnStatus): boolean {
  return (RETURN_RECEIVED_STATUSES as readonly ReturnStatus[]).includes(status);
}

export const RETURN_WINDOW_DAYS = SHOP.returnDays;
export const RETURN_WINDOW_MS = RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export const RETURN_MAX_PHOTOS = 3;
export const RETURN_MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const RETURN_PHOTO_BUCKET = "doi-tra";
export const RETURN_PHOTO_URL_TTL_SECONDS = 300;
export const RETURN_MAX_DESCRIPTION_LENGTH = 1000;
export const RETURN_MAX_NOTE_LENGTH = 500;
export const RETURN_MAX_ITEM_QUANTITY = 999_999;
export const RETURN_LIST_PAGE_SIZE = 20;

/** Nhạc cụ đặt lên miệng có điều kiện riêng vì vệ sinh, tiệm sẽ kiểm trước khi nhận. */
export const KEN_SAO_SLUG = "ken-sao";
export const KEN_SAO_NOTE =
  "nhạc cụ đặt lên miệng chỉ nhận lại khi bị lỗi, giao sai hoặc còn nguyên tem niêm phong";

export const RETURN_VERIFY_FAILED_MESSAGE =
  "Không tìm thấy đơn hàng khớp thông tin xác minh.";
export const RETURN_NOT_COMPLETED_MESSAGE =
  "Chỉ đơn đã hoàn tất mới được yêu cầu đổi trả.";
export const RETURN_EXPIRED_MESSAGE = `Đã quá thời hạn ${RETURN_WINDOW_DAYS} ngày để yêu cầu đổi trả.`;
export const RETURN_OPEN_EXISTS_MESSAGE =
  "Đơn này đang có yêu cầu đổi trả chưa xử lý xong.";
export const RETURN_QUANTITY_EXCEEDED_MESSAGE =
  "Số lượng đổi trả vượt quá số lượng đã mua hoặc đã trả trước đó.";
export const RETURN_ITEM_INVALID_MESSAGE =
  "Món đổi trả không hợp lệ hoặc không thuộc đơn hàng này.";
export const RETURN_ITEM_QUANTITY_ERROR_MESSAGE =
  "Số lượng trả phải là số nguyên từ 1 trở lên.";
export const RETURN_DESCRIPTION_REQUIRED_MESSAGE =
  "Cần mô tả tình trạng hàng cần đổi trả.";
export const RETURN_DESCRIPTION_TOO_LONG_MESSAGE = `Mô tả tối đa ${RETURN_MAX_DESCRIPTION_LENGTH} ký tự.`;
export const RETURN_NOTE_TOO_LONG_MESSAGE = `Ghi chú tối đa ${RETURN_MAX_NOTE_LENGTH} ký tự.`;
export const RETURN_REASON_REQUIRED_MESSAGE = "Chọn lý do đổi trả.";
export const RETURN_ITEMS_REQUIRED_MESSAGE =
  "Chọn ít nhất một món cần đổi trả.";
export const RETURN_PHOTO_COUNT_MESSAGE = `Tối đa ${RETURN_MAX_PHOTOS} ảnh cho một yêu cầu đổi trả.`;
export const RETURN_PHOTO_TOTAL_MESSAGE =
  "Tổng dung lượng ảnh tối đa 4 MB. Hãy chọn ảnh nhỏ hơn.";
export const RETURN_PHOTO_EMPTY_MESSAGE = "Ảnh chọn không hợp lệ hoặc rỗng.";
export const RETURN_PHOTO_TYPE_MESSAGE =
  "Chỉ nhận ảnh JPEG, PNG hoặc WebP. Ảnh được kiểm theo nội dung, không theo đuôi file.";
export const RETURN_PHOTO_UPLOAD_ERROR_MESSAGE =
  "Không tải được ảnh lên. Vui lòng thử lại.";
export const RETURN_ACTION_ERROR_MESSAGE =
  "Không gửi được yêu cầu đổi trả. Vui lòng thử lại.";
export const RETURN_ADMIN_ACTION_ERROR_MESSAGE =
  "Không cập nhật được yêu cầu đổi trả. Vui lòng thử lại.";
export const RETURN_LIST_ERROR_MESSAGE =
  "Không tải được danh sách yêu cầu đổi trả. Vui lòng thử lại.";
export const RETURN_DETAIL_ERROR_MESSAGE =
  "Không tải được thông tin yêu cầu đổi trả. Vui lòng thử lại.";
export const RETURN_NOT_FOUND_MESSAGE = "Không tìm thấy yêu cầu đổi trả.";
export const RETURN_STAFF_FORBIDDEN_MESSAGE = "Bạn không có quyền quản trị.";
export const RETURN_REJECT_NOTE_REQUIRED_MESSAGE =
  "Cần ghi lý do từ chối yêu cầu đổi trả.";
export const RETURN_REVIEW_CONFLICT_MESSAGE =
  "Yêu cầu đổi trả này không còn ở trạng thái chờ duyệt. Hãy tải lại trang.";
export const RETURN_RECEIVE_CONFLICT_MESSAGE =
  "Yêu cầu đổi trả này không còn ở trạng thái chờ nhận hàng. Hãy tải lại trang.";
export const RETURN_RECEIVE_QUANTITY_MESSAGE =
  "Số lượng bán lại được cộng hàng hỏng phải bằng số lượng trả.";
export const RETURN_RECEIVE_MISSING_MESSAGE =
  "Phải nhập số lượng cho mọi món trong yêu cầu.";
export const RETURN_RECEIVE_INVALID_MESSAGE =
  "Số lượng nhận lại không hợp lệ.";
export const RETURN_REFUND_NOT_READY_MESSAGE =
  "Chỉ ghi hoàn tiền sau khi đã nhận lại hàng.";
export const RETURN_REFUND_TOO_MUCH_MESSAGE =
  "Số tiền hoàn vượt quá giá trị món đã trả cộng phí giao chưa hoàn.";
export const RETURN_REFUND_AMOUNT_INVALID_MESSAGE =
  "Số tiền hoàn phải là số nguyên không âm.";
export const RETURN_REFUND_METHOD_INVALID_MESSAGE = "Chọn cách hoàn tiền.";
export const RETURN_REFUND_CONFLICT_MESSAGE =
  "Yêu cầu đổi trả này không còn ở trạng thái chờ hoàn tiền. Hãy tải lại trang.";
export const RETURN_ORDER_STATUS_CONFLICT_MESSAGE =
  "Đơn hàng không còn ở trạng thái hoàn tất. Hãy tải lại trang.";
export const RETURN_SUBMITTED_MESSAGE =
  "Đã gửi yêu cầu đổi trả. Tiệm sẽ kiểm tra và phản hồi.";
export const RETURN_ALL_RETURNED_MESSAGE =
  "Bạn đã gửi trả hết các món trong đơn này.";

/** Đúng mốc hết hạn (now >= hoàn tất + 7 ngày) thì đóng, giống database. */
export function isReturnWindowOpen(
  completedAt: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!completedAt) return false;
  const completedMs = new Date(completedAt).getTime();
  if (!Number.isFinite(completedMs)) return false;
  return nowMs < completedMs + RETURN_WINDOW_MS;
}

export function remainingReturnQuantities(
  items: { id: string; quantity: number }[],
  returned: { orderItemId: string; quantity: number }[],
): Record<string, number> {
  const returnedByItem = new Map<string, number>();
  for (const row of returned) {
    returnedByItem.set(
      row.orderItemId,
      (returnedByItem.get(row.orderItemId) ?? 0) + row.quantity,
    );
  }

  const remaining: Record<string, number> = {};
  for (const item of items) {
    const used = returnedByItem.get(item.id) ?? 0;
    remaining[item.id] = Math.max(0, item.quantity - used);
  }
  return remaining;
}

export type PhotoSelectionCheck =
  | { ok: true; totalBytes: number }
  | { ok: false; error: string };

/** Kiểm số ảnh và tổng dung lượng trước khi gửi; byte đầu kiểm ở server. */
export function checkPhotoSelection(
  files: { name: string; size: number }[],
): PhotoSelectionCheck {
  const selected = files.filter((file) => !(file.size === 0 && file.name === ""));
  if (selected.length > RETURN_MAX_PHOTOS) {
    return { ok: false, error: RETURN_PHOTO_COUNT_MESSAGE };
  }
  let totalBytes = 0;
  for (const file of selected) {
    if (file.size <= 0) {
      return { ok: false, error: RETURN_PHOTO_EMPTY_MESSAGE };
    }
    totalBytes += file.size;
  }
  if (totalBytes > RETURN_MAX_PHOTO_BYTES) {
    return { ok: false, error: RETURN_PHOTO_TOTAL_MESSAGE };
  }
  return { ok: true, totalBytes };
}

export const returnItemSelectionSchema = z.strictObject({
  orderItemId: z.uuid("Món không hợp lệ."),
  quantity: z
    .number("Số lượng trả phải là số nguyên.")
    .int("Số lượng trả phải là số nguyên.")
    .min(1, "Số lượng trả phải từ 1 trở lên.")
    .max(RETURN_MAX_ITEM_QUANTITY, "Số lượng trả quá lớn."),
});

export type ReturnItemSelection = z.infer<typeof returnItemSelectionSchema>;

export const returnRequestSchema = z
  .strictObject({
    phone: z.string().trim().max(30, "Số điện thoại quá dài."),
    reason: returnReasonSchema,
    description: z
      .string()
      .trim()
      .min(1, RETURN_DESCRIPTION_REQUIRED_MESSAGE)
      .max(RETURN_MAX_DESCRIPTION_LENGTH, RETURN_DESCRIPTION_TOO_LONG_MESSAGE),
    items: z
      .array(returnItemSelectionSchema)
      .min(1, RETURN_ITEMS_REQUIRED_MESSAGE)
      .max(50, "Yêu cầu có quá nhiều món."),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.orderItemId)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "orderItemId"],
          message: "Mỗi món chỉ chọn một lần.",
        });
      }
      seen.add(item.orderItemId);
    });
  });

export type ReturnRequestInput = z.infer<typeof returnRequestSchema>;

export type ReturnField =
  | "phone"
  | "reason"
  | "description"
  | "items"
  | "photos";

export type ReturnFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<ReturnField, string>>;
};

export const INITIAL_RETURN_STATE: ReturnFormState = { status: "idle" };

export function returnFieldErrors(
  error: z.ZodError,
): Partial<Record<ReturnField, string>> {
  const fields: Partial<Record<ReturnField, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (
      (key === "phone" ||
        key === "reason" ||
        key === "description" ||
        key === "items") &&
      !fields[key]
    ) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

export function readReturnItemSelections(formData: FormData): {
  items: ReturnItemSelection[];
  invalidQuantity: boolean;
} {
  const items: ReturnItemSelection[] = [];
  const seen = new Set<string>();
  let invalidQuantity = false;

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("chon-") || value !== "1") continue;
    const orderItemId = key.slice("chon-".length);
    if (seen.has(orderItemId)) continue;
    seen.add(orderItemId);

    const raw = formData.get(`sl-${orderItemId}`);
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!/^[1-9]\d{0,5}$/.test(text)) {
      invalidQuantity = true;
      continue;
    }
    items.push({ orderItemId, quantity: Number(text) });
  }

  return { items, invalidQuantity };
}

/** Chỉ hiển thị lỗi nghiệp vụ đã biết từ hàm SQL, tránh lộ chi tiết database. */
export function returnErrorMessage(message: string | null | undefined): string {
  const raw = message ?? "";
  if (raw.includes("Không tìm thấy đơn hàng khớp thông tin xác minh")) {
    return RETURN_VERIFY_FAILED_MESSAGE;
  }
  if (
    raw.includes("Chỉ đơn đã hoàn tất") ||
    raw.includes("Không tìm thấy mốc hoàn tất")
  ) {
    return RETURN_NOT_COMPLETED_MESSAGE;
  }
  if (raw.includes("Đã quá thời hạn")) return RETURN_EXPIRED_MESSAGE;
  if (raw.includes("đang có yêu cầu đổi trả")) {
    return RETURN_OPEN_EXISTS_MESSAGE;
  }
  if (raw.includes("vượt quá số lượng")) {
    return RETURN_QUANTITY_EXCEEDED_MESSAGE;
  }
  if (
    raw.includes("Món không thuộc đơn") ||
    raw.includes("Món đổi trả không hợp lệ") ||
    raw.includes("Yêu cầu đổi trả phải có ít nhất một món")
  ) {
    return RETURN_ITEM_INVALID_MESSAGE;
  }
  if (raw.includes("Cần mô tả")) return RETURN_DESCRIPTION_REQUIRED_MESSAGE;
  if (raw.includes("Mô tả tối đa")) return RETURN_DESCRIPTION_TOO_LONG_MESSAGE;
  if (raw.includes("Tối đa 3 ảnh")) return RETURN_PHOTO_COUNT_MESSAGE;
  if (raw.includes("Đường dẫn ảnh không hợp lệ")) {
    return RETURN_PHOTO_EMPTY_MESSAGE;
  }
  if (raw.includes("Lý do đổi trả không hợp lệ")) {
    return RETURN_REASON_REQUIRED_MESSAGE;
  }
  return RETURN_ACTION_ERROR_MESSAGE;
}

export const reviewReturnSchema = z
  .strictObject({
    decision: z.enum(
      ["da_duyet", "tu_choi"],
      "Chọn duyệt hoặc từ chối yêu cầu.",
    ),
    note: z
      .string()
      .trim()
      .max(RETURN_MAX_NOTE_LENGTH, RETURN_NOTE_TOO_LONG_MESSAGE),
  })
  .superRefine((data, ctx) => {
    if (data.decision === "tu_choi" && data.note.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: RETURN_REJECT_NOTE_REQUIRED_MESSAGE,
      });
    }
  });

export type ReviewReturnInput = z.infer<typeof reviewReturnSchema>;

const quantityTextSchema = z
  .string()
  .trim()
  .min(1, "Nhập số lượng cho mỗi ô.")
  .regex(/^\d{1,7}$/, RETURN_RECEIVE_INVALID_MESSAGE)
  .transform((value) => Number(value))
  .pipe(
    z
      .number()
      .int(RETURN_RECEIVE_INVALID_MESSAGE)
      .min(0, RETURN_RECEIVE_INVALID_MESSAGE)
      .max(RETURN_MAX_ITEM_QUANTITY, "Số lượng quá lớn."),
  );

export const receiveReturnItemFormSchema = z.strictObject({
  returnItemId: z.uuid("Món nhận lại không hợp lệ."),
  restockQuantity: quantityTextSchema,
  damagedQuantity: quantityTextSchema,
});

export const receiveReturnFormSchema = z
  .strictObject({
    note: z
      .string()
      .trim()
      .max(RETURN_MAX_NOTE_LENGTH, RETURN_NOTE_TOO_LONG_MESSAGE),
    items: z
      .array(receiveReturnItemFormSchema)
      .min(1, RETURN_RECEIVE_MISSING_MESSAGE)
      .max(100, "Yêu cầu có quá nhiều món."),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.returnItemId)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "returnItemId"],
          message: RETURN_RECEIVE_INVALID_MESSAGE,
        });
      }
      seen.add(item.returnItemId);
    });
  });

export type ReceiveReturnFormInput = z.infer<typeof receiveReturnFormSchema>;

export const refundFormSchema = z.strictObject({
  amount: z
    .string()
    .trim()
    .min(1, "Nhập số tiền đã hoàn.")
    .regex(/^\d{1,10}$/, RETURN_REFUND_AMOUNT_INVALID_MESSAGE)
    .transform((value) => Number(value))
    .pipe(
      z
        .number()
        .int(RETURN_REFUND_AMOUNT_INVALID_MESSAGE)
        .min(0, RETURN_REFUND_AMOUNT_INVALID_MESSAGE)
        .max(2_147_483_647, "Số tiền hoàn quá lớn."),
    ),
  method: refundMethodSchema,
});

export type RefundFormInput = z.infer<typeof refundFormSchema>;

export type ReturnActionField = "note" | "decision" | "amount" | "method" | "items";

export type ReturnActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<ReturnActionField, string>>;
};

export const INITIAL_RETURN_ACTION_STATE: ReturnActionState = { status: "idle" };

export function reviewReturnFieldErrors(
  error: z.ZodError,
): Partial<Record<ReturnActionField, string>> {
  const fields: Partial<Record<ReturnActionField, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if ((key === "note" || key === "decision") && !fields[key]) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

export function receiveReturnFieldErrors(
  error: z.ZodError,
): Partial<Record<ReturnActionField, string>> {
  const fields: Partial<Record<ReturnActionField, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (key === "note" && !fields.note) {
      fields.note = issue.message;
    }
    if (key === "items" && !fields.items) {
      fields.items = issue.message;
    }
  }
  return fields;
}

export function refundFieldErrors(
  error: z.ZodError,
): Partial<Record<ReturnActionField, string>> {
  const fields: Partial<Record<ReturnActionField, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if ((key === "amount" || key === "method") && !fields[key]) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

/** Chỉ hiển thị lỗi nghiệp vụ đã biết từ hàm SQL quản trị. */
export function returnAdminErrorMessage(
  message: string | null | undefined,
): string {
  const raw = message ?? "";
  if (raw.includes("Không tìm thấy yêu cầu đổi trả")) {
    return RETURN_NOT_FOUND_MESSAGE;
  }
  if (raw.includes("Không tìm thấy đơn hàng")) {
    return "Không tìm thấy đơn hàng.";
  }
  if (raw.includes("Người thực hiện không có quyền quản trị")) {
    return RETURN_STAFF_FORBIDDEN_MESSAGE;
  }
  if (raw.includes("Quyết định duyệt")) {
    return "Quyết định duyệt yêu cầu không hợp lệ.";
  }
  if (raw.includes("Cần ghi lý do từ chối")) {
    return RETURN_REJECT_NOTE_REQUIRED_MESSAGE;
  }
  if (raw.includes("Ghi chú tối đa")) return RETURN_NOTE_TOO_LONG_MESSAGE;
  if (
    raw.includes("không còn ở trạng thái chờ duyệt") ||
    raw.includes("vừa được người khác xử lý")
  ) {
    return RETURN_REVIEW_CONFLICT_MESSAGE;
  }
  if (raw.includes("không còn ở trạng thái chờ nhận hàng")) {
    return RETURN_RECEIVE_CONFLICT_MESSAGE;
  }
  if (raw.includes("Số lượng bán lại cộng hàng hỏng")) {
    return RETURN_RECEIVE_QUANTITY_MESSAGE;
  }
  if (raw.includes("Phải nhập số lượng cho mọi món")) {
    return RETURN_RECEIVE_MISSING_MESSAGE;
  }
  if (
    raw.includes("Số lượng nhận lại không hợp lệ") ||
    raw.includes("Món nhận lại không hợp lệ") ||
    raw.includes("Món trong yêu cầu đổi trả không hợp lệ") ||
    raw.includes("Thiếu số lượng nhận lại")
  ) {
    return RETURN_RECEIVE_INVALID_MESSAGE;
  }
  if (raw.includes("Chỉ ghi hoàn tiền sau khi")) {
    return RETURN_REFUND_NOT_READY_MESSAGE;
  }
  if (raw.includes("Số tiền hoàn vượt quá")) {
    return RETURN_REFUND_TOO_MUCH_MESSAGE;
  }
  if (
    raw.includes("Số tiền hoàn không hợp lệ") ||
    raw.includes("Số tiền hoàn phải")
  ) {
    return RETURN_REFUND_AMOUNT_INVALID_MESSAGE;
  }
  if (raw.includes("Cách hoàn tiền không hợp lệ")) {
    return RETURN_REFUND_METHOD_INVALID_MESSAGE;
  }
  if (raw.includes("không còn ở trạng thái hoàn tất")) {
    return RETURN_ORDER_STATUS_CONFLICT_MESSAGE;
  }
  if (raw.includes("Không đủ tồn kho")) {
    return "Không đủ tồn kho để nhận lại hàng.";
  }
  return RETURN_ADMIN_ACTION_ERROR_MESSAGE;
}

export const createReturnRequestResultSchema = z.object({
  id: z.uuid(),
  order_id: z.uuid(),
  status: z.literal("cho_duyet"),
  created_at: z.string().min(1),
});

export const reviewReturnResultSchema = z.object({
  id: z.uuid(),
  order_id: z.uuid(),
  status: z.enum(["da_duyet", "tu_choi"]),
  review_note: z.string().nullable(),
  reviewed_by: z.uuid(),
  reviewed_at: z.string().min(1),
});

export const receiveReturnResultSchema = z.object({
  id: z.uuid(),
  order_id: z.uuid(),
  status: z.literal("da_nhan_hang"),
  order_status: orderStatusSchema,
  restocked: z.number().int().min(0),
  damaged: z.number().int().min(0),
  received_by: z.uuid(),
  received_at: z.string().min(1),
});

export const markRefundedResultSchema = z.object({
  id: z.uuid(),
  order_id: z.uuid(),
  status: z.literal("da_hoan_tien"),
  refund_amount: z.number().int().min(0),
  refund_method: refundMethodSchema,
  refunded_by: z.uuid(),
  refunded_at: z.string().min(1),
});
