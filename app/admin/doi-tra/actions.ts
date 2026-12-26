"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminAccess } from "@/lib/admin";
import { formatVnd } from "@/lib/money";
import {
  markRefundedResultSchema,
  receiveReturnFormSchema,
  receiveReturnResultSchema,
  refundFieldErrors,
  refundFormSchema,
  RETURN_ADMIN_ACTION_ERROR_MESSAGE,
  RETURN_NOT_FOUND_MESSAGE,
  RETURN_REFUND_CONFLICT_MESSAGE,
  RETURN_REVIEW_CONFLICT_MESSAGE,
  RETURN_RECEIVE_CONFLICT_MESSAGE,
  REFUND_METHOD_LABELS,
  returnAdminErrorMessage,
  reviewReturnFieldErrors,
  reviewReturnResultSchema,
  reviewReturnSchema,
  type ReturnActionState,
} from "@/lib/returns";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function invalidIdState(): ReturnActionState {
  return { status: "error", message: RETURN_NOT_FOUND_MESSAGE };
}

function revalidateReturnPaths(returnId: string): void {
  revalidatePath("/admin/doi-tra");
  revalidatePath(`/admin/doi-tra/${returnId}`);
}

export async function reviewReturnAction(
  returnId: string,
  _previous: ReturnActionState,
  formData: FormData,
): Promise<ReturnActionState> {
  const supabase = await createServerSupabaseClient();
  // Luôn kiểm vai trò từ phiên đăng nhập, không tin người làm do form gửi lên.
  const access = await requireAdminAccess(supabase);

  if (!z.uuid().safeParse(returnId).success) {
    return invalidIdState();
  }

  const parsed = reviewReturnSchema.safeParse({
    decision: formText(formData, "decision"),
    note: formText(formData, "note"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại thông tin duyệt yêu cầu.",
      fieldErrors: reviewReturnFieldErrors(parsed.error),
    };
  }

  const { data, error } = await createServiceSupabaseClient().rpc(
    "review_return",
    {
      p_return_id: returnId,
      p_decision: parsed.data.decision,
      p_note: parsed.data.note === "" ? null : parsed.data.note,
      p_staff: access.user.id,
    },
  );

  if (error) {
    const message = returnAdminErrorMessage(error.message);
    if (
      message === RETURN_REVIEW_CONFLICT_MESSAGE ||
      message === RETURN_NOT_FOUND_MESSAGE
    ) {
      revalidateReturnPaths(returnId);
    }
    return { status: "error", message };
  }

  const result = reviewReturnResultSchema.safeParse(data);
  if (!result.success) {
    return { status: "error", message: RETURN_ADMIN_ACTION_ERROR_MESSAGE };
  }

  revalidateReturnPaths(returnId);
  return {
    status: "success",
    message:
      result.data.status === "da_duyet"
        ? "Đã duyệt yêu cầu đổi trả. Chờ khách mang hàng tới tiệm."
        : "Đã từ chối yêu cầu đổi trả.",
  };
}

function readReceiveItems(
  formData: FormData,
): { returnItemId: string; restockQuantity: string; damagedQuantity: string }[] {
  const ids = new Set<string>();
  for (const key of formData.keys()) {
    if (key.startsWith("restock-")) {
      ids.add(key.slice("restock-".length));
    }
  }
  return [...ids].map((returnItemId) => ({
    returnItemId,
    restockQuantity: formText(formData, `restock-${returnItemId}`),
    damagedQuantity: formText(formData, `damaged-${returnItemId}`),
  }));
}

export async function receiveReturnAction(
  returnId: string,
  _previous: ReturnActionState,
  formData: FormData,
): Promise<ReturnActionState> {
  const supabase = await createServerSupabaseClient();
  const access = await requireAdminAccess(supabase);

  if (!z.uuid().safeParse(returnId).success) {
    return invalidIdState();
  }

  const parsed = receiveReturnFormSchema.safeParse({
    note: formText(formData, "note"),
    items: readReceiveItems(formData),
  });
  if (!parsed.success) {
    const fields: ReturnActionState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (key === "note" && !fields.note) fields.note = issue.message;
      if (key === "items" && !fields.items) fields.items = issue.message;
    }
    return {
      status: "error",
      message: "Kiểm tra lại số lượng nhận lại từng món.",
      fieldErrors: fields,
    };
  }

  const { data, error } = await createServiceSupabaseClient().rpc(
    "receive_return",
    {
      p_return_id: returnId,
      p_items: parsed.data.items,
      p_note: parsed.data.note === "" ? null : parsed.data.note,
      p_staff: access.user.id,
    },
  );

  if (error) {
    const message = returnAdminErrorMessage(error.message);
    if (
      message === RETURN_RECEIVE_CONFLICT_MESSAGE ||
      message === RETURN_NOT_FOUND_MESSAGE
    ) {
      revalidateReturnPaths(returnId);
    }
    return { status: "error", message };
  }

  const result = receiveReturnResultSchema.safeParse(data);
  if (!result.success) {
    return { status: "error", message: RETURN_ADMIN_ACTION_ERROR_MESSAGE };
  }

  revalidateReturnPaths(returnId);
  revalidatePath("/admin/don-hang");
  revalidatePath(`/admin/don-hang/${result.data.order_id}`);
  revalidatePath("/admin/kho");
  revalidatePath("/admin");

  const baseMessage = `Đã nhận lại hàng đổi trả (cộng tồn ${result.data.restocked}, ghi nhận hỏng ${result.data.damaged}).`;
  return {
    status: "success",
    message:
      result.data.order_status === "doi_tra"
        ? `${baseMessage} Đơn đã chuyển sang trạng thái Đổi trả.`
        : baseMessage,
  };
}

export async function refundReturnAction(
  returnId: string,
  _previous: ReturnActionState,
  formData: FormData,
): Promise<ReturnActionState> {
  const supabase = await createServerSupabaseClient();
  const access = await requireAdminAccess(supabase);

  if (!z.uuid().safeParse(returnId).success) {
    return invalidIdState();
  }

  const parsed = refundFormSchema.safeParse({
    amount: formText(formData, "amount"),
    method: formText(formData, "method"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại thông tin hoàn tiền.",
      fieldErrors: refundFieldErrors(parsed.error),
    };
  }

  const { data, error } = await createServiceSupabaseClient().rpc(
    "mark_refunded",
    {
      p_return_id: returnId,
      p_amount: parsed.data.amount,
      p_method: parsed.data.method,
      p_staff: access.user.id,
    },
  );

  if (error) {
    const message = returnAdminErrorMessage(error.message);
    if (
      message === RETURN_REFUND_CONFLICT_MESSAGE ||
      message === RETURN_NOT_FOUND_MESSAGE
    ) {
      revalidateReturnPaths(returnId);
    }
    return { status: "error", message };
  }

  const result = markRefundedResultSchema.safeParse(data);
  if (!result.success) {
    return { status: "error", message: RETURN_ADMIN_ACTION_ERROR_MESSAGE };
  }

  revalidateReturnPaths(returnId);
  return {
    status: "success",
    message: `Đã ghi nhận hoàn ${formatVnd(result.data.refund_amount)} qua ${REFUND_METHOD_LABELS[result.data.refund_method]}.`,
  };
}
