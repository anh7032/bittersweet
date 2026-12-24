"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  applyNewPassword,
  attemptLogin,
  getSiteUrl,
  registerAccount,
  requestPasswordReset,
  safeNextPath,
  type AuthFormState,
} from "@/lib/auth";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

function formText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function getClientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return requestHeaders.get("x-real-ip")?.trim() || "local";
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
