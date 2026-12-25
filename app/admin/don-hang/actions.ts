"use server";

import { revalidatePath } from "next/cache";
import { ORDER_STATUS_LABELS, requireAdminAccess } from "@/lib/admin";
import {
  changeOrderStatusResultSchema,
  changeOrderStatusSchema,
  ORDER_ACTION_ERROR_MESSAGE,
  ORDER_NOT_FOUND_MESSAGE,
  orderStatusErrorMessage,
  orderStatusFieldErrors,
  STALE_ORDER_MESSAGE,
  type OrderActionState,
} from "@/lib/order-status";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function changeOrderStatusAction(
  orderId: string,
  _previousState: OrderActionState,
  formData: FormData,
): Promise<OrderActionState> {
  const supabase = await createServerSupabaseClient();
  // Luôn kiểm vai trò từ phiên đăng nhập, không tin người làm do form gửi lên.
  const access = await requireAdminAccess(supabase);

  const values = {
    fromStatus: formText(formData, "fromStatus"),
    toStatus: formText(formData, "toStatus"),
    note: formText(formData, "note"),
  };
  const parsed = changeOrderStatusSchema.safeParse({ orderId, ...values });

  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại thông tin đổi trạng thái.",
      fieldErrors: orderStatusFieldErrors(parsed.error),
      values,
    };
  }

  const { data, error } = await createServiceSupabaseClient().rpc(
    "change_order_status",
    {
      p_order_id: parsed.data.orderId,
      p_from: parsed.data.fromStatus,
      p_to: parsed.data.toStatus,
      p_note: parsed.data.note,
      p_staff: access.user.id,
    },
  );

  if (error) {
    const message = orderStatusErrorMessage(error.message);
    // Đơn vừa bị người khác đổi hoặc đã mất: làm mới trang để thấy trạng thái thật.
    if (message === STALE_ORDER_MESSAGE || message === ORDER_NOT_FOUND_MESSAGE) {
      revalidatePath("/admin/don-hang");
      revalidatePath(`/admin/don-hang/${orderId}`);
    }
    return { status: "error", message, values };
  }

  const result = changeOrderStatusResultSchema.safeParse(data);
  if (!result.success) {
    return { status: "error", message: ORDER_ACTION_ERROR_MESSAGE, values };
  }

  revalidatePath("/admin/don-hang");
  revalidatePath(`/admin/don-hang/${orderId}`);

  return {
    status: "success",
    message: `Đã chuyển đơn sang “${ORDER_STATUS_LABELS[result.data.to_status]}”.`,
  };
}
