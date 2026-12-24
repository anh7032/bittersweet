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
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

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
