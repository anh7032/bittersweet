import { redirect } from "next/navigation";
import { confirmRecoveryToken, safeNextPath } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = safeNextPath(
    url.searchParams.get("next"),
    "/tai-khoan/dat-lai-mat-khau",
  );

  const supabase = await createServerSupabaseClient();
  const confirmed =
    type === "recovery" && tokenHash
      ? await confirmRecoveryToken(supabase, tokenHash)
      : false;

  if (!confirmed) {
    redirect("/tai-khoan/quen-mat-khau?loi=het-han");
  }

  redirect(next);
}
