"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  allowAttempts,
  AUTH_RATE_LIMITS,
  RATE_LIMIT_MESSAGE,
} from "@/lib/auth";
import { getClientIp } from "@/lib/client-ip";
import {
  removeReturnPhotos,
  uploadReturnPhotos,
} from "@/lib/return-service";
import {
  checkPhotoSelection,
  createReturnRequestResultSchema,
  readReturnItemSelections,
  RETURN_ACTION_ERROR_MESSAGE,
  RETURN_ITEM_QUANTITY_ERROR_MESSAGE,
  RETURN_OPEN_EXISTS_MESSAGE,
  RETURN_SUBMITTED_MESSAGE,
  returnErrorMessage,
  returnFieldErrors,
  returnRequestSchema,
  type ReturnFormState,
} from "@/lib/returns";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function submitReturnRequestAction(
  orderId: string,
  _previous: ReturnFormState,
  formData: FormData,
): Promise<ReturnFormState> {
  const idCheck = z.uuid().safeParse(orderId);
  if (!idCheck.success) {
    return { status: "error", message: RETURN_ACTION_ERROR_MESSAGE };
  }

  const rawPhotos = formData
    .getAll("photos")
    .filter((entry): entry is File => typeof entry !== "string")
    .filter((file) => file.name !== "" || file.size > 0);
  const photoCheck = checkPhotoSelection(
    rawPhotos.map((file) => ({ name: file.name, size: file.size })),
  );
  if (!photoCheck.ok) {
    return {
      status: "error",
      message: photoCheck.error,
      fieldErrors: { photos: photoCheck.error },
    };
  }

  const selections = readReturnItemSelections(formData);
  const parsed = returnRequestSchema.safeParse({
    phone: formText(formData, "phone"),
    reason: formText(formData, "reason"),
    description: formText(formData, "description"),
    items: selections.items,
  });
  const fieldErrors = parsed.success
    ? {}
    : returnFieldErrors(parsed.error);
  if (selections.invalidQuantity) {
    fieldErrors.items = RETURN_ITEM_QUANTITY_ERROR_MESSAGE;
  }
  if (!parsed.success || selections.invalidQuantity) {
    return {
      status: "error",
      message: "Kiểm tra lại thông tin yêu cầu đổi trả.",
      fieldErrors,
    };
  }

  const service = createServiceSupabaseClient();
  const allowed = await allowAttempts(service, [
    {
      action: "return",
      kind: "code",
      value: orderId,
      ...AUTH_RATE_LIMITS.returnOrder,
    },
    {
      action: "return",
      kind: "ip",
      value: await getClientIp(),
      ...AUTH_RATE_LIMITS.returnIp,
    },
  ]);
  if (!allowed) {
    return { status: "error", message: RATE_LIMIT_MESSAGE };
  }

  const supabase = await createServerSupabaseClient();
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id ?? null;

  const photoBytes = await Promise.all(
    rawPhotos.map(async (file) => ({
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );
  const upload = await uploadReturnPhotos(service, orderId, photoBytes);
  if (!upload.ok) {
    return {
      status: "error",
      message: upload.error,
      fieldErrors: { photos: upload.error },
    };
  }

  const { data, error } = await service.rpc("create_return_request", {
    p_order_id: orderId,
    p_phone: parsed.data.phone,
    p_user_id: userId,
    p_reason: parsed.data.reason,
    p_description: parsed.data.description,
    p_photo_paths: upload.paths,
    p_items: parsed.data.items,
  });

  if (error) {
    await removeReturnPhotos(service, upload.paths);
    const message = returnErrorMessage(error.message);
    if (message === RETURN_OPEN_EXISTS_MESSAGE) {
      revalidatePath(`/don-hang/${orderId}/doi-tra`);
    }
    return { status: "error", message };
  }

  const result = createReturnRequestResultSchema.safeParse(data);
  if (!result.success) {
    await removeReturnPhotos(service, upload.paths);
    return { status: "error", message: RETURN_ACTION_ERROR_MESSAGE };
  }

  revalidatePath("/admin/doi-tra");
  revalidatePath(`/don-hang/${orderId}`);
  revalidatePath(`/don-hang/${orderId}/doi-tra`);

  return { status: "success", message: RETURN_SUBMITTED_MESSAGE };
}
