"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminAccess } from "@/lib/admin";
import {
  createAdminProduct,
  createAdminVariant,
  deleteAdminProduct,
  deleteAdminVariant,
  setAdminProductStatus,
  setAdminVariantActive,
  updateAdminProduct,
  updateAdminVariant,
  type MutationResult,
  type ProductFormState,
  type ProductFormValues,
  type ProductStatus,
  type VariantFormState,
  type VariantFormValues,
} from "@/lib/admin-products";
import {
  createAdminUnit,
  updateAdminUnit,
  type UnitFormState,
  type UnitFormValues,
} from "@/lib/admin-units";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";
import {
  deleteAdminMedia,
  MAX_MEDIA_BYTES,
  MEDIA_EMPTY_MESSAGE,
  MEDIA_TOO_LARGE_MESSAGE,
  moveAdminMedia,
  uploadAdminMedia,
  type MediaFormState,
  type MediaFormValues,
  type MediaMoveDirection,
  type MediaMutationResult,
} from "@/lib/media";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readProductValues(formData: FormData): ProductFormValues {
  const intent = formText(formData, "intent");
  const rawStatus = formText(formData, "status");
  let status: ProductStatus = "draft";

  if (intent === "draft") {
    status = "draft";
  } else if (intent === "publish") {
    status = "published";
  } else if (
    rawStatus === "draft" ||
    rawStatus === "published" ||
    rawStatus === "archived"
  ) {
    status = rawStatus;
  }

  return {
    name: formText(formData, "name"),
    slug: formText(formData, "slug"),
    categoryId: formText(formData, "categoryId"),
    brandId: formText(formData, "brandId"),
    description: formText(formData, "description"),
    price: formText(formData, "price"),
    shipSize: formText(formData, "shipSize") as ProductFormValues["shipSize"],
    status,
  };
}

function readVariantValues(formData: FormData): VariantFormValues {
  return {
    name: formText(formData, "name"),
    sku: formText(formData, "sku"),
    color: formText(formData, "color"),
    size: formText(formData, "size"),
    price: formText(formData, "price"),
    isActive: formData.get("isActive") !== "off",
  };
}

function readMediaValues(formData: FormData): MediaFormValues {
  return {
    alt: formText(formData, "alt"),
    sourceUrl: formText(formData, "sourceUrl"),
    author: formText(formData, "author"),
    license: formText(formData, "license"),
  };
}

function forbiddenFields(formData: FormData): Record<string, string> {
  const extras: Record<string, string> = {};
  if (formData.has("stock")) extras.stock = formText(formData, "stock");
  if (formData.has("reserved")) extras.reserved = formText(formData, "reserved");
  return extras;
}

export async function createProductAction(
  _previousState: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const values = readProductValues(formData);
  const result = await createAdminProduct(
    supabase,
    createServiceSupabaseClient,
    values,
  );

  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
      values,
    };
  }

  revalidatePath("/admin/san-pham");
  redirect(`/admin/san-pham/${result.id}?da-luu=1`);
}

export async function updateProductAction(
  productId: string,
  _previousState: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const values = readProductValues(formData);
  const result = await updateAdminProduct(
    supabase,
    createServiceSupabaseClient,
    productId,
    values,
  );

  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
      values,
    };
  }

  revalidatePath("/admin/san-pham");
  revalidatePath(`/admin/san-pham/${productId}`);
  revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);

  return {
    status: "success",
    message: "Đã lưu thay đổi sản phẩm.",
    values,
  };
}

export async function setProductStatusAction(
  productId: string,
  status: ProductStatus,
): Promise<MutationResult> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const result = await setAdminProductStatus(
    supabase,
    createServiceSupabaseClient,
    productId,
    status,
  );

  if (result.ok) {
    revalidatePath("/admin/san-pham");
    revalidatePath(`/admin/san-pham/${productId}`);
    revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);
  }

  return result;
}

export async function deleteProductAction(
  productId: string,
): Promise<MutationResult> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const result = await deleteAdminProduct(
    supabase,
    createServiceSupabaseClient,
    productId,
  );

  if (result.ok) {
    revalidatePath("/admin/san-pham");
    redirect("/admin/san-pham?da-xoa=1");
  }

  return result;
}

export async function createVariantAction(
  productId: string,
  previousState: VariantFormState,
  formData: FormData,
): Promise<VariantFormState> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const values = readVariantValues(formData);
  const result = await createAdminVariant(
    supabase,
    createServiceSupabaseClient,
    { productId, ...values, ...forbiddenFields(formData) },
  );

  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
      values,
      resetKey: previousState.resetKey ?? 0,
    };
  }

  revalidatePath(`/admin/san-pham/${productId}`);
  revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);

  return {
    status: "success",
    message: "Đã thêm biến thể mới (tồn kho mặc định là 0).",
    resetKey: (previousState.resetKey ?? 0) + 1,
  };
}

export async function updateVariantAction(
  productId: string,
  variantId: string,
  _previousState: VariantFormState,
  formData: FormData,
): Promise<VariantFormState> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const values = readVariantValues(formData);
  const result = await updateAdminVariant(
    supabase,
    createServiceSupabaseClient,
    { productId, variantId, ...values, ...forbiddenFields(formData) },
  );

  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
      values,
    };
  }

  revalidatePath(`/admin/san-pham/${productId}`);
  revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);

  return {
    status: "success",
    message: "Đã lưu biến thể.",
    values,
  };
}

function readUnitValues(formData: FormData): UnitFormValues {
  return {
    serial: formText(formData, "serial"),
    price: formText(formData, "price"),
    weight: formText(formData, "weight"),
    condition: formText(formData, "condition"),
  };
}

export async function createUnitAction(
  productId: string,
  previousState: UnitFormState,
  formData: FormData,
): Promise<UnitFormState> {
  const supabase = await createServerSupabaseClient();
  const result = await createAdminUnit(supabase, createServiceSupabaseClient, {
    productId,
    ...readUnitValues(formData),
  });
  const resetKey = previousState.resetKey ?? 0;
  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
      resetKey,
    };
  }

  revalidatePath(`/admin/san-pham/${productId}`);
  return {
    status: "success",
    message:
      "Đã thêm món và nhập kho 1 cái. Tải ảnh thật của món ở mục ảnh phía trên.",
    resetKey: resetKey + 1,
  };
}

export async function updateUnitAction(
  productId: string,
  variantId: string,
  _previousState: UnitFormState,
  formData: FormData,
): Promise<UnitFormState> {
  const supabase = await createServerSupabaseClient();
  const result = await updateAdminUnit(supabase, createServiceSupabaseClient, {
    productId,
    variantId,
    ...readUnitValues(formData),
  });
  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
    };
  }

  revalidatePath(`/admin/san-pham/${productId}`);
  return { status: "success", message: "Đã lưu thông tin món." };
}

export async function setVariantActiveAction(
  productId: string,
  variantId: string,
  isActive: boolean,
): Promise<MutationResult> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const result = await setAdminVariantActive(
    supabase,
    createServiceSupabaseClient,
    productId,
    variantId,
    isActive,
  );

  if (result.ok) {
    revalidatePath(`/admin/san-pham/${productId}`);
    revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);
  }

  return result;
}

export async function deleteVariantAction(
  productId: string,
  variantId: string,
): Promise<MutationResult> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const result = await deleteAdminVariant(
    supabase,
    createServiceSupabaseClient,
    productId,
    variantId,
  );

  if (result.ok) {
    revalidatePath(`/admin/san-pham/${productId}`);
    revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);
  }

  return result;
}

export async function uploadMediaAction(
  productId: string,
  previousState: MediaFormState,
  formData: FormData,
): Promise<MediaFormState> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const resetKey = previousState.resetKey ?? 0;
  const values = readMediaValues(formData);
  const rawFile = formData.get("file");

  if (!(rawFile instanceof File) || rawFile.size === 0) {
    return {
      status: "error",
      message: MEDIA_EMPTY_MESSAGE,
      fieldErrors: { file: MEDIA_EMPTY_MESSAGE },
      values,
      resetKey,
    };
  }

  if (rawFile.size > MAX_MEDIA_BYTES) {
    return {
      status: "error",
      message: MEDIA_TOO_LARGE_MESSAGE,
      fieldErrors: { file: MEDIA_TOO_LARGE_MESSAGE },
      values,
      resetKey,
    };
  }

  const bytes = new Uint8Array(await rawFile.arrayBuffer());
  const result = await uploadAdminMedia(
    supabase,
    createServiceSupabaseClient,
    productId,
    { bytes, metadata: values, variantId: formText(formData, "variantId") },
  );

  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      fieldErrors: result.fieldErrors,
      values,
      resetKey,
    };
  }

  revalidatePath(`/admin/san-pham/${productId}`);
  revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);

  return {
    status: "success",
    message: "Đã tải lên.",
    resetKey: resetKey + 1,
  };
}

export async function deleteMediaAction(
  productId: string,
  mediaId: string,
): Promise<MediaMutationResult> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const result = await deleteAdminMedia(
    supabase,
    createServiceSupabaseClient,
    productId,
    mediaId,
  );

  if (result.ok) {
    revalidatePath(`/admin/san-pham/${productId}`);
    revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);
  }

  return result;
}

export async function moveMediaAction(
  productId: string,
  mediaId: string,
  direction: MediaMoveDirection,
): Promise<MediaMutationResult> {
  const supabase = await createServerSupabaseClient();
  await requireAdminAccess(supabase);

  const result = await moveAdminMedia(
    supabase,
    createServiceSupabaseClient,
    productId,
    mediaId,
    direction,
  );

  if (result.ok) {
    revalidatePath(`/admin/san-pham/${productId}`);
    revalidatePath(`/admin/san-pham/${productId}/xem-truoc`);
  }

  return result;
}
