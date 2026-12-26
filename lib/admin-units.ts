import { z } from "zod";
import { requireAdminAccess } from "./admin";
import {
  GENERIC_ACTION_ERROR_MESSAGE,
  priceSchema,
  type MutationResult,
} from "./admin-products";
import type { AuthClient } from "./supabase/server";

export type UnitFormValues = {
  serial: string;
  price: string;
  weight: string;
  condition: string;
};

export type UnitFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<keyof UnitFormValues, string>>;
  /** Tăng mỗi lần thêm món thành công để xóa trắng form. */
  resetKey?: number;
};

export const SERIAL_TAKEN_MESSAGE =
  "Số seri này đã có trong tiệm. Kiểm tra lại, hoặc thêm tên hãng phía trước nếu là món khác.";

/** Đọc cân nặng gõ bằng kg ("3,6" hoặc "3.6") thành gam; trống là chưa cân. */
export function parseWeight(raw: string): number | null | undefined {
  const text = raw.trim().replace(",", ".");
  if (text === "") return null;
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(text)) return undefined;
  const grams = Math.round(Number(text) * 1000);
  return grams >= 1 && grams <= 1_000_000 ? grams : undefined;
}

const unitFields = {
  productId: z.uuid(),
  serial: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9._-]{0,59}$/,
      "Số seri gồm chữ không dấu, số và ký tự . _ -, tối đa 60 ký tự.",
    ),
  weight: z.string().transform((raw, ctx) => {
    const grams = parseWeight(raw);
    if (grams === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Nhập cân nặng theo kg, ví dụ 3,6. Chưa cân thì để trống.",
      });
      return z.NEVER;
    }
    return grams;
  }),
  condition: z
    .string()
    .trim()
    .min(1, "Ghi tình trạng món, kể cả khi không có vết xước.")
    .max(2000, "Tình trạng tối đa 2.000 ký tự."),
};

const unitCreateSchema = z.object({ ...unitFields, price: priceSchema });
const unitUpdateSchema = z.object({ ...unitFields, variantId: z.uuid() });

function invalid(error: z.ZodError): MutationResult {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    fieldErrors[String(issue.path[0])] ??= issue.message;
  }
  return { ok: false, error: "Kiểm tra lại thông tin món.", fieldErrors };
}

function failed(error: { code: string }): MutationResult {
  // 23505: trùng số seri, hoặc trùng SKU của một biến thể khác.
  return error.code === "23505"
    ? {
        ok: false,
        error: SERIAL_TAKEN_MESSAGE,
        fieldErrors: { serial: SERIAL_TAKEN_MESSAGE },
      }
    : { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
}

export async function createAdminUnit(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  input: unknown,
): Promise<MutationResult> {
  const { user } = await requireAdminAccess(supabase);
  const parsed = unitCreateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const { data, error } = await getServiceClient().rpc("create_unit", {
    p_product_id: parsed.data.productId,
    p_serial: parsed.data.serial,
    p_price: parsed.data.price,
    p_weight_grams: parsed.data.weight,
    p_condition: parsed.data.condition,
    p_actor_id: user.id,
  });
  return error ? failed(error) : { ok: true, id: data };
}

export async function updateAdminUnit(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  input: unknown,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);
  const parsed = unitUpdateSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const { error } = await getServiceClient().rpc("update_unit", {
    p_product_id: parsed.data.productId,
    p_variant_id: parsed.data.variantId,
    p_serial: parsed.data.serial,
    p_weight_grams: parsed.data.weight,
    p_condition: parsed.data.condition,
  });
  return error ? failed(error) : { ok: true, id: parsed.data.variantId };
}
