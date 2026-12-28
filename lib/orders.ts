import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "./database.types";
import type { Delivery } from "./shipping";
import type { AuthClient } from "./supabase/server";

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

export type PlaceOrderInput = CreateOrderInput & {
  recipient: {
    name: string;
    phone: string;
    /** Khách không để lại thì không gửi email xác nhận. */
    email: string | null;
    delivery: Delivery;
    address: string | null;
    note: string | null;
  };
  shippingFee: number;
  /** Tổng khách nhìn thấy lúc bấm đặt. Database tính ra khác thì không tạo đơn. */
  expectedTotal: number;
  allowSample: boolean;
  /** Tài khoản đang đăng nhập, lấy ở server. */
  userId?: string | null;
};

export type PlaceOrderResult =
  | { ok: true; id: string; paymentMethod: OrderResult["payment_method"] }
  | { ok: false; reason: "stock" | "total" | "sample" | "mixed" | "unknown" };

const REASONS: Record<string, "stock" | "total" | "sample" | "mixed"> = {
  "Không đủ tồn kho": "stock",
  "Không tìm thấy biến thể": "stock",
  "Sản phẩm không còn bán": "stock",
  "Tổng tiền đã đổi": "total",
  "Hàng mẫu chưa bán": "sample",
  "Hàng mẫu phải đặt riêng": "mixed",
};

export async function placeOrder(
  input: PlaceOrderInput,
): Promise<PlaceOrderResult> {
  const supabase = createServiceClient();
  const { email, ...recipient } = input.recipient;
  const { data, error } = await supabase.rpc("place_order", {
    p_idempotency_key: input.idempotencyKey,
    p_payment_method: input.paymentMethod,
    p_items: input.items,
    p_recipient: { ...recipient, user_id: input.userId ?? null },
    p_shipping_fee: input.shippingFee,
    p_expected_total: input.expectedTotal,
    p_allow_sample: input.allowSample,
  });

  if (error) {
    const reason = REASONS[error.message];
    // Không ghi cả error: details của database chép nguyên tên, số điện thoại, địa chỉ.
    if (!reason) console.error("Không tạo được đơn", error.code, error.message);
    return { ok: false, reason: reason ?? "unknown" };
  }
  const order = orderResultSchema.parse(data);
  if (email) {
    // Đơn đã đặt xong, không lưu được email thì chỉ mất thư xác nhận.
    const saved = await supabase
      .from("orders")
      .update({ recipient_email: email })
      .eq("id", order.id)
      .is("recipient_email", null);
    if (saved.error) console.error("Không lưu được email của đơn", order.id, saved.error.code);
  }
  return { ok: true, id: order.id, paymentMethod: order.payment_method };
}

/** Chỉ đổi được khi đơn còn chờ chuyển khoản và chưa quá hạn; database tự kiểm. */
export async function switchOrderToCod(
  id: string,
): Promise<{ ok: true; paymentLinkId: string | null } | { ok: false }> {
  if (!z.uuid().safeParse(id).success) return { ok: false };

  const supabase = createServiceClient();
  const { error } = await supabase.rpc("switch_order_to_cod", {
    p_order_id: id,
  });
  if (error) {
    console.error("Không đổi được đơn sang COD", error.message);
    return { ok: false };
  }

  const { data } = await supabase
    .from("orders")
    .select("payment_link_id")
    .eq("id", id)
    .maybeSingle();
  return { ok: true, paymentLinkId: data?.payment_link_id ?? null };
}

/** Phải đúng cả mã đơn và số điện thoại. Sai cái nào cũng chỉ trả null. */
export async function findOrderId(
  code: string,
  phone: string,
): Promise<string | null> {
  const { data, error } = await createServiceClient()
    .from("orders")
    .select("id")
    .eq("code", code)
    .eq("recipient_phone", phone)
    .maybeSingle();

  if (error) throw new Error("Không tra được đơn hàng", { cause: error });
  return data?.id ?? null;
}

/** Khách xem đơn bằng link có mã ngẫu nhiên, nên chỉ trả những gì trang kết quả cần, không có địa chỉ hay số điện thoại. */
export async function loadOrderSummary(id: string) {
  if (!z.uuid().safeParse(id).success) return null;

  const { data, error } = await createServiceClient()
    .from("orders")
    .select(
      "code, status, payment_method, delivery, shipping_fee, total, is_demo, created_at, order_items(id, product_name, variant_name, quantity, line_total)",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error("Không đọc được đơn hàng", { cause: error });
  return data;
}

/**
 * Đọc bằng phiên của khách, không dùng service_role: database chỉ trả đơn của chính họ.
 * shortcut: chỉ hiện 50 đơn gần nhất, thêm phân trang khi có khách vượt mức này.
 */
export async function loadMyOrders(supabase: AuthClient) {
  const { data, error } = await supabase
    .from("orders")
    .select("id, code, status, total, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw new Error("Không đọc được đơn của bạn", { cause: error });
  return data;
}

/** Người nhận chỉ hiện cho chủ đơn đang đăng nhập. Người khác, kể cả có link đơn, nhận null. */
export async function loadMyRecipient(supabase: AuthClient, id: string) {
  if (!(await supabase.auth.getUser()).data.user) return null;

  const { data, error } = await supabase
    .from("orders")
    .select("recipient_name, recipient_phone, address, note")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error("Không đọc được người nhận", { cause: error });
  return data;
}
