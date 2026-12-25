import { z } from "zod";
import type { Database } from "./database.types";

export type OrderStatus = Database["public"]["Enums"]["order_status"];

export const ORDER_STATUS_VALUES = [
  "cho_thanh_toan",
  "da_xac_nhan",
  "dang_dong_goi",
  "dang_giao",
  "hoan_tat",
  "het_han",
  "da_huy",
  "doi_tra",
  "can_xu_ly",
] as const satisfies readonly OrderStatus[];

export const orderStatusSchema = z.enum(ORDER_STATUS_VALUES);

export const ORDER_NOTE_MAX_LENGTH = 500;
export const ORDER_NOTE_REQUIRED_MESSAGE =
  "Cần ghi lý do hủy đơn hoặc xử lý đơn";
export const ORDER_NOTE_TOO_LONG_MESSAGE = `Lý do tối đa ${ORDER_NOTE_MAX_LENGTH} ký tự.`;
export const STALE_ORDER_MESSAGE = "Đơn vừa được người khác đổi";
export const ORDER_NOT_FOUND_MESSAGE = "Không tìm thấy đơn hàng.";
export const ORDER_ACTION_ERROR_MESSAGE =
  "Không đổi được trạng thái đơn. Vui lòng thử lại.";
export const ORDER_LOAD_ERROR_MESSAGE =
  "Không tải được danh sách đơn. Vui lòng thử lại.";
export const ORDER_DETAIL_LOAD_ERROR_MESSAGE =
  "Không tải được thông tin đơn. Vui lòng thử lại.";

/**
 * Máy trạng thái đơn hàng, khớp với hàm change_order_status trong database.
 * Đơn cũ chưa ghi delivery (null) được coi như giao hàng, không phải nhận tại tiệm.
 */
export function isTransitionAllowed(
  from: OrderStatus,
  to: OrderStatus,
  delivery: string | null,
): boolean {
  if (from === to) return false;

  if (to === "da_huy") {
    return (
      from === "cho_thanh_toan" ||
      from === "da_xac_nhan" ||
      from === "dang_dong_goi" ||
      from === "dang_giao" ||
      from === "can_xu_ly"
    );
  }

  if (from === "da_xac_nhan") return to === "dang_dong_goi";

  if (from === "dang_dong_goi") {
    return delivery === "tai_tiem" ? to === "hoan_tat" : to === "dang_giao";
  }

  if (from === "dang_giao") return to === "hoan_tat";
  if (from === "can_xu_ly") return to === "da_xac_nhan";
  return false;
}

/** Chỉ trả các trạng thái đích hợp lệ để giao diện dựng nút. */
export function allowedOrderTransitions(
  from: OrderStatus,
  delivery: string | null,
): OrderStatus[] {
  return ORDER_STATUS_VALUES.filter((to) =>
    isTransitionAllowed(from, to, delivery),
  );
}

const TRANSITION_ACTION_LABELS: Record<string, string> = {
  "da_xac_nhan->dang_dong_goi": "Bắt đầu đóng gói",
  "dang_dong_goi->dang_giao": "Giao hàng",
  "dang_dong_goi->hoan_tat": "Hoàn tất tại tiệm",
  "dang_giao->hoan_tat": "Hoàn tất giao hàng",
  "can_xu_ly->da_xac_nhan": "Xác nhận lại đơn",
  "cho_thanh_toan->da_huy": "Hủy đơn",
  "da_xac_nhan->da_huy": "Hủy đơn",
  "dang_dong_goi->da_huy": "Hủy đơn",
  "dang_giao->da_huy": "Hủy đơn",
  "can_xu_ly->da_huy": "Hủy đơn",
};

export function orderTransitionActionLabel(
  from: OrderStatus,
  to: OrderStatus,
): string {
  return TRANSITION_ACTION_LABELS[`${from}->${to}`] ?? "Đổi trạng thái";
}

/** Hủy đơn và mọi thao tác xử lý đơn can_xu_ly bắt buộc ghi lý do. */
export function requiresStatusNote(from: OrderStatus, to: OrderStatus): boolean {
  return to === "da_huy" || from === "can_xu_ly";
}

export function statusNoteRequiredMessage(
  from: OrderStatus,
  to: OrderStatus,
): string {
  if (to === "da_huy") return "Cần ghi lý do hủy đơn.";
  if (from === "can_xu_ly") return "Cần ghi lý do xử lý đơn.";
  return `${ORDER_NOTE_REQUIRED_MESSAGE}.`;
}

export type OrderStatusTone =
  | "urgent"
  | "confirmed"
  | "packing"
  | "delivering"
  | "done"
  | "muted";

export function orderStatusTone(status: OrderStatus): OrderStatusTone {
  switch (status) {
    case "can_xu_ly":
      return "urgent";
    case "da_xac_nhan":
      return "confirmed";
    case "dang_dong_goi":
      return "packing";
    case "dang_giao":
      return "delivering";
    case "hoan_tat":
      return "done";
    default:
      return "muted";
  }
}

export type OrderActionField = "fromStatus" | "toStatus" | "note";

export type OrderActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<OrderActionField, string>>;
  /** Dữ liệu đã gõ, trả lại khi lỗi để không mất lý do. */
  values?: Partial<Record<OrderActionField, string>>;
};

export const INITIAL_ORDER_ACTION_STATE: OrderActionState = { status: "idle" };

export const changeOrderStatusSchema = z
  .strictObject({
    orderId: z.uuid(ORDER_NOT_FOUND_MESSAGE),
    fromStatus: orderStatusSchema,
    toStatus: orderStatusSchema,
    note: z
      .string()
      .trim()
      .max(ORDER_NOTE_MAX_LENGTH, ORDER_NOTE_TOO_LONG_MESSAGE),
  })
  .superRefine((data, ctx) => {
    if (
      requiresStatusNote(data.fromStatus, data.toStatus) &&
      data.note.length === 0
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: statusNoteRequiredMessage(data.fromStatus, data.toStatus),
      });
    }
  });

export function orderStatusFieldErrors(
  error: z.ZodError,
): Partial<Record<OrderActionField, string>> {
  const fields: Partial<Record<OrderActionField, string>> = {};

  for (const issue of error.issues) {
    const key = issue.path[0];
    if (
      (key === "fromStatus" || key === "toStatus" || key === "note") &&
      !fields[key]
    ) {
      fields[key] = issue.message;
    }
  }

  return fields;
}

export const changeOrderStatusResultSchema = z.object({
  order_id: z.uuid(),
  from_status: orderStatusSchema,
  to_status: orderStatusSchema,
  note: z.string().nullable(),
  created_at: z.string().min(1),
});

/** Chỉ hiển thị lỗi nghiệp vụ đã biết từ hàm SQL, tránh lộ chi tiết database. */
export function orderStatusErrorMessage(
  message: string | null | undefined,
): string {
  const raw = message ?? "";

  if (raw.includes("Đơn vừa được người khác đổi")) {
    return STALE_ORDER_MESSAGE;
  }
  if (raw.includes("Cần ghi lý do")) {
    return `${ORDER_NOTE_REQUIRED_MESSAGE}.`;
  }
  if (raw.includes("Lý do tối đa")) {
    return ORDER_NOTE_TOO_LONG_MESSAGE;
  }
  if (raw.includes("Không đủ tồn kho")) {
    return "Không đủ tồn kho để giữ hàng lại cho đơn.";
  }
  if (raw.includes("Không tìm thấy đơn hàng")) {
    return ORDER_NOT_FOUND_MESSAGE;
  }
  if (raw.includes("Người thực hiện không có quyền quản trị")) {
    return "Bạn không có quyền quản trị.";
  }
  if (raw.includes("Không thể chuyển đơn")) {
    return "Không thể chuyển đơn sang trạng thái này.";
  }
  if (raw.includes("Dữ liệu tồn của đơn không hợp lệ")) {
    return "Dữ liệu tồn của đơn không hợp lệ. Vui lòng kiểm tra lại kho.";
  }

  return ORDER_ACTION_ERROR_MESSAGE;
}
