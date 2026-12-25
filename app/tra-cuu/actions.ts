"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  allowAttempts,
  AUTH_RATE_LIMITS,
  RATE_LIMIT_MESSAGE,
} from "@/lib/auth";
import { lookupSchema, type LookupState } from "@/lib/checkout";
import { getClientIp } from "@/lib/client-ip";
import { findOrderId } from "@/lib/orders";
import { createServiceSupabaseClient } from "@/lib/supabase/server";

export async function lookupOrderAction(
  _previous: LookupState,
  formData: FormData,
): Promise<LookupState> {
  const parsed = lookupSchema.safeParse({
    code: String(formData.get("code") ?? ""),
    phone: String(formData.get("phone") ?? ""),
  });
  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors;
    return {
      fieldErrors: { code: errors.code?.[0], phone: errors.phone?.[0] },
    };
  }

  const { code, phone } = parsed.data;
  const allowed = await allowAttempts(createServiceSupabaseClient(), [
    { action: "lookup", kind: "code", value: code, ...AUTH_RATE_LIMITS.lookupCode },
    {
      action: "lookup",
      kind: "ip",
      value: await getClientIp(),
      ...AUTH_RATE_LIMITS.lookupIp,
    },
  ]);
  if (!allowed) return { message: RATE_LIMIT_MESSAGE };

  const id = await findOrderId(code, phone);
  // Không nói sai mã hay sai số, để không ai dò được mã đơn nào có thật.
  if (!id) {
    return {
      message: "Không thấy đơn nào khớp cả mã đơn và số điện thoại này.",
    };
  }
  redirect(`/don-hang/${id}`);
}
