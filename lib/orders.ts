import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "./database.types";

export const createOrderSchema = z.strictObject({
  idempotencyKey: z.string().trim().min(1).max(128),
  paymentMethod: z.enum(["chuyen_khoan", "cod"]),
  items: z
    .array(
      z.strictObject({
        variantId: z.uuid(),
        quantity: z.number().int().min(1).max(999_999),
      }),
    )
    .min(1),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const orderResultSchema = z.object({
  id: z.uuid(),
  code: z.string().min(1),
  status: z.enum([
    "cho_thanh_toan",
    "da_xac_nhan",
    "dang_dong_goi",
    "dang_giao",
    "hoan_tat",
    "het_han",
    "da_huy",
    "doi_tra",
    "can_xu_ly",
  ]),
  payment_method: z.enum(["chuyen_khoan", "cod"]),
  total: z.number().int().min(0),
  expires_at: z.string().min(1).nullable(),
  created_at: z.string().min(1),
  idempotent: z.boolean(),
});

export type OrderResult = z.infer<typeof orderResultSchema>;

function createServiceClient(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY",
    );
  }

  return createClient<Database>(url, key, {
    auth: { persistSession: false },
  });
}

export async function createOrder(
  input: CreateOrderInput,
): Promise<OrderResult> {
  const parsed = createOrderSchema.parse(input);
  const supabase = createServiceClient();

  const { data, error } = await supabase.rpc("create_order", {
    p_idempotency_key: parsed.idempotencyKey,
    p_payment_method: parsed.paymentMethod,
    p_items: parsed.items,
  });

  if (error) {
    throw new Error(error.message);
  }

  return orderResultSchema.parse(data);
}
