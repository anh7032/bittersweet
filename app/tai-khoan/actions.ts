"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getClientIp } from "@/lib/client-ip";
import {
  applyNewPassword,
  attemptLogin,
  getSiteUrl,
  registerAccount,
  requestPasswordReset,
  safeNextPath,
  type AuthFormState,
} from "@/lib/auth";
import { profileSchema, type ProfileState } from "@/lib/checkout";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function registerAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const supabase = await createServerSupabaseClient();
  const state = await registerAccount(supabase, {
    email: formText(formData, "email"),
    password: formText(formData, "password"),
    confirmPassword: formText(formData, "confirmPassword"),
  });

  if (state.status === "success") {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      redirect("/tai-khoan");
    }
  }

  return { ...state, email: formText(formData, "email") };
}

export async function loginAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const supabase = await createServerSupabaseClient();
  const state = await attemptLogin(
    supabase,
    createServiceSupabaseClient(),
    {
      email: formText(formData, "email"),
      password: formText(formData, "password"),
    },
    await getClientIp(),
  );

  if (state.status === "success") {
    redirect(safeNextPath(formText(formData, "next"), "/tai-khoan"));
  }

  return { ...state, email: formText(formData, "email") };
}

export async function forgotPasswordAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const supabase = await createServerSupabaseClient();
  const state = await requestPasswordReset(
    supabase,
    createServiceSupabaseClient(),
    { email: formText(formData, "email") },
    await getClientIp(),
    `${getSiteUrl()}/tai-khoan/xac-thuc`,
  );
  return { ...state, email: formText(formData, "email") };
}

export async function resetPasswordAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const supabase = await createServerSupabaseClient();
  const state = await applyNewPassword(supabase, {
    password: formText(formData, "password"),
    confirmPassword: formText(formData, "confirmPassword"),
  });

  if (state.status === "success") {
    redirect("/tai-khoan?dat-lai=1");
  }

  return state;
}

export async function logoutAction(): Promise<void> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/tai-khoan/dang-nhap");
}

export async function updateProfileAction(
  _previousState: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const parsed = profileSchema.safeParse({
    name: formText(formData, "name"),
    phone: formText(formData, "phone"),
    address: formText(formData, "address"),
  });
  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors;
    return {
      status: "error",
      fieldErrors: {
        name: errors.name?.[0],
        phone: errors.phone?.[0],
        address: errors.address?.[0],
      },
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/tai-khoan/dang-nhap");

  const { name, phone, address } = parsed.data;
  const { data: saved, error } = await supabase
    .from("profiles")
    .update({
      full_name: name || null,
      phone: phone || null,
      address: address || null,
    })
    .eq("id", data.user.id)
    .select("id");

  if (error || saved.length === 0) {
    console.error("Không lưu được hồ sơ", error?.code, error?.message);
    return { status: "error", message: "Chưa lưu được. Bạn thử lại nhé." };
  }
  return { status: "success", message: "Đã lưu." };
}
