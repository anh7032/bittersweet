"use server";

import { revalidatePath } from "next/cache";
import { requireAdminAccess } from "@/lib/admin";
import {
  restockResultSchema,
  restockSchema,
  STOCK_ACTION_ERROR_MESSAGE,
  stockErrorMessage,
  stockFieldErrors,
  stocktakeResultSchema,
  stocktakeSchema,
  type StockFormState,
} from "@/lib/stock";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function restockAction(
  _previousState: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const supabase = await createServerSupabaseClient();
  // Luôn kiểm vai trò từ phiên đăng nhập, không tin người làm do form gửi lên.
  const access = await requireAdminAccess(supabase);

  const values = {
    variantId: formText(formData, "variantId"),
    quantity: formText(formData, "quantity"),
    note: formText(formData, "note"),
  };
  const parsed = restockSchema.safeParse(values);

  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại thông tin nhập hàng.",
      fieldErrors: stockFieldErrors(parsed.error),
      values,
    };
  }

  const { data, error } = await createServiceSupabaseClient().rpc(
    "restock_variant",
    {
      p_variant_id: parsed.data.variantId,
      p_quantity: parsed.data.quantity,
      p_actor_id: access.user.id,
      ...(parsed.data.note ? { p_note: parsed.data.note } : {}),
    },
  );

  if (error) {
    return {
      status: "error",
      message: stockErrorMessage(error.message),
      values,
    };
  }

  const result = restockResultSchema.safeParse(data);
  if (!result.success) {
    return { status: "error", message: STOCK_ACTION_ERROR_MESSAGE, values };
  }

  revalidatePath("/admin/kho");

  return {
    status: "success",
    message: `Đã nhập ${result.data.quantity} sản phẩm. Tồn còn bán được: ${result.data.stock}.`,
  };
}

export async function stocktakeAction(
  _previousState: StockFormState,
  formData: FormData,
): Promise<StockFormState> {
  const supabase = await createServerSupabaseClient();
  const access = await requireAdminAccess(supabase);

  const values = {
    variantId: formText(formData, "variantId"),
    counted: formText(formData, "counted"),
    note: formText(formData, "note"),
  };
  const parsed = stocktakeSchema.safeParse(values);

  if (!parsed.success) {
    return {
      status: "error",
      message: "Kiểm tra lại thông tin kiểm kho.",
      fieldErrors: stockFieldErrors(parsed.error),
      values,
    };
  }

  const { data, error } = await createServiceSupabaseClient().rpc(
    "stocktake_variant",
    {
      p_variant_id: parsed.data.variantId,
      p_counted: parsed.data.counted,
      p_actor_id: access.user.id,
      p_note: parsed.data.note,
    },
  );

  if (error) {
    return {
      status: "error",
      message: stockErrorMessage(error.message),
      values,
    };
  }

  const result = stocktakeResultSchema.safeParse(data);
  if (!result.success) {
    return { status: "error", message: STOCK_ACTION_ERROR_MESSAGE, values };
  }

  revalidatePath("/admin/kho");

  if (!result.data.changed) {
    return {
      status: "success",
      message: `Số đếm khớp hàng trên kệ (${result.data.counted}). Tồn còn bán được giữ nguyên: ${result.data.stock}.`,
    };
  }

  const sign = result.data.delta > 0 ? "+" : "";
  return {
    status: "success",
    message: `Đã kiểm kho: tồn còn bán được ${result.data.previous_stock} → ${result.data.stock} (${sign}${result.data.delta}).`,
  };
}
