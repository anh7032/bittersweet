import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAdminAccess } from "./auth";
import type { Database } from "./database.types";
import type { AuthClient } from "./supabase/server";

export type AdminRole = "nhan_vien" | "chu_tiem";
export type OrderStatus = Database["public"]["Enums"]["order_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];

export const PENDING_ORDER_STATUSES = [
  "can_xu_ly",
  "da_xac_nhan",
  "dang_dong_goi",
  "cho_thanh_toan",
] as const satisfies readonly OrderStatus[];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  chuyen_khoan: "Chuyển khoản",
  cod: "COD",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  cho_thanh_toan: "Chờ thanh toán",
  da_xac_nhan: "Đã xác nhận",
  dang_dong_goi: "Đang đóng gói",
  dang_giao: "Đang giao",
  hoan_tat: "Hoàn tất",
  het_han: "Hết hạn",
  da_huy: "Đã hủy",
  doi_tra: "Đổi trả",
  can_xu_ly: "Cần xử lý",
};

export const PENDING_ORDERS_ERROR_MESSAGE =
  "Không tải được danh sách đơn cần xử lý. Vui lòng thử lại.";

export const pendingOrderSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  created_at: z.string().min(1),
  payment_method: z.enum(["chuyen_khoan", "cod"]),
  status: z.enum([
    "cho_thanh_toan",
    "da_xac_nhan",
    "dang_dong_goi",
    "dang_giao",
    "hoan_tat",
    "het_han",
    "da_huy",
    "doi_tra",
    "can_xu_ly",
  ]),
  total: z.number().int().min(0),
});

export type PendingOrder = z.infer<typeof pendingOrderSchema>;

export type PendingOrdersResult =
  | { ok: true; orders: PendingOrder[] }
  | { ok: false; error: string };

export class AdminAccessError extends Error {
  readonly reason: "unauthenticated" | "forbidden";

  constructor(reason: "unauthenticated" | "forbidden") {
    super(
      reason === "unauthenticated"
        ? "Bạn cần đăng nhập để vào khu vực quản trị."
        : "Tài khoản của bạn không có quyền thực hiện thao tác quản trị.",
    );
    this.name = "AdminAccessError";
    this.reason = reason;
  }
}

export type VerifiedAdmin = {
  user: User;
  role: AdminRole;
};

/** Kiểm vai trò nhân viên/chủ tiệm cho server action và hàm đọc dữ liệu quản trị. */
export async function requireAdminAccess(
  supabase: AuthClient,
): Promise<VerifiedAdmin> {
  const access = await getAdminAccess(supabase);
  if (!access.allowed) {
    throw new AdminAccessError(access.reason);
  }
  return { user: access.user, role: access.role };
}

/** Kiểm vai trò cho từng trang trong /admin; không đủ quyền thì chuyển hướng. */
export async function requireAdminOrRedirect(
  supabase: AuthClient,
  nextPath = "/admin",
): Promise<VerifiedAdmin> {
  const access = await getAdminAccess(supabase);
  if (!access.allowed) {
    if (access.reason === "unauthenticated") {
      redirect(`/tai-khoan/dang-nhap?next=${nextPath}`);
    }
    redirect("/tai-khoan?loi=khong-co-quyen");
  }
  return { user: access.user, role: access.role };
}

export function getAdminDisplayName(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): string {
  const metaName =
    user.user_metadata && typeof user.user_metadata.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  if (metaName) return metaName;
  if (user.email) return user.email;
  return "Tài khoản quản trị";
}

export function formatVnd(amount: number): string {
  const formatted = new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 0,
  }).format(Math.trunc(amount));
  return `${formatted}\u00A0₫`;
}

export function formatVietnamDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Kiểm vai trò xong mới khởi tạo service client để đọc danh sách đơn cần xử lý.
 * Không trả dữ liệu cá nhân khách hàng.
 */
export async function loadPendingOrders(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
): Promise<PendingOrdersResult> {
  await requireAdminAccess(supabase);

  const service = getServiceClient();
  const { data, error } = await service
    .from("orders")
    .select("id, code, created_at, payment_method, status, total")
    .in("status", [...PENDING_ORDER_STATUSES])
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return { ok: false, error: PENDING_ORDERS_ERROR_MESSAGE };
  }

  const parsed = z.array(pendingOrderSchema).safeParse(data ?? []);
  if (!parsed.success) {
    return { ok: false, error: PENDING_ORDERS_ERROR_MESSAGE };
  }

  // Ưu tiên đơn cần xử lý khẩn (can_xu_ly) lên đầu, còn lại giữ mới nhất trước.
  const orders = [...parsed.data].sort((a, b) => {
    const aUrgent = a.status === "can_xu_ly" ? 0 : 1;
    const bUrgent = b.status === "can_xu_ly" ? 0 : 1;
    if (aUrgent !== bUrgent) return aUrgent - bUrgent;
    return b.created_at.localeCompare(a.created_at);
  });

  return { ok: true, orders };
}
