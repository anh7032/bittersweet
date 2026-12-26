"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminAccess } from "@/lib/admin";
import {
  createInspection,
  deleteInspection,
  INSPECTION_PHOTO_ERROR,
} from "@/lib/inspection-service";
import {
  INSPECTION_MAX_PHOTO_BYTES,
  INSPECTION_MAX_PHOTOS,
  type InspectionFormState,
} from "@/lib/inspections";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

const ANSWER_PREFIX = "kq-";

export async function createInspectionAction(
  orderItemId: string,
  _previousState: InspectionFormState,
  formData: FormData,
): Promise<InspectionFormState> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  const files = formData
    .getAll("photos")
    .filter((file): file is File => file instanceof File && file.size > 0);
  if (
    files.length > INSPECTION_MAX_PHOTOS ||
    files.some((file) => file.size > INSPECTION_MAX_PHOTO_BYTES)
  ) {
    return {
      status: "error",
      message: INSPECTION_PHOTO_ERROR,
      fieldErrors: { photos: INSPECTION_PHOTO_ERROR },
    };
  }

  const answers: Record<string, string> = {};
  for (const key of formData.keys()) {
    if (key.startsWith(ANSWER_PREFIX)) {
      answers[key.slice(ANSWER_PREFIX.length)] = text(key);
    }
  }

  const result = await createInspection(
    supabase,
    createServiceSupabaseClient,
    orderItemId,
    {
      kind: text("kind"),
      answers,
      note: text("note"),
      inspectorName: text("inspectorName"),
    },
    await Promise.all(
      files.map(async (file) => new Uint8Array(await file.arrayBuffer())),
    ),
  );
  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
    };
  }

  revalidatePath("/admin/phieu-kiem");
  revalidatePath(`/admin/don-hang/${result.orderId}`);
  redirect(`/admin/phieu-kiem/${result.id}`);
}

export async function deleteInspectionAction(id: string): Promise<{ ok: boolean }> {
  const supabase = await createServerSupabaseClient();
  const ok = await deleteInspection(supabase, createServiceSupabaseClient, id);
  if (!ok) return { ok };

  revalidatePath("/admin/phieu-kiem");
  redirect("/admin/phieu-kiem");
}
