import { z } from "zod";
import {
  getAdminDisplayName,
  requireAdminAccess,
} from "./admin";
import type { Database } from "./database.types";
import type { AuthClient } from "./supabase/server";

export type StockMoveReason = Database["public"]["Enums"]["stock_move_reason"];

export const LOW_STOCK_THRESHOLD = 5;
export const LOW_STOCK_LIMIT = 20;
export const VARIANTS_PAGE_SIZE = 10;
export const HISTORY_PAGE_SIZE = 10;
export const NOTE_MAX_LENGTH = 500;
export const RESTOCK_MAX_QUANTITY = 1_000_000;
export const STOCKTAKE_MAX_COUNTED = 2_147_483_647;

export const ACTOR_SYSTEM_LABEL = "Hệ thống";
export const ACTOR_MISSING_LABEL = "Tài khoản đã xóa";

export const STOCK_MOVE_REASON_LABELS: Record<StockMoveReason, string> = {
  dat_hang: "Giữ hàng cho đơn",
  het_han: "Hết hạn giữ hàng",
  huy_don: "Trả hàng do hủy đơn",
  nhap_hang: "Nhập hàng",
  kiem_kho: "Kiểm kho",
  doi_tra: "Nhận lại hàng đổi trả",
};

export const WAREHOUSE_ERROR_MESSAGE =
  "Không tải được dữ liệu kho. Vui lòng thử lại.";
export const STOCK_ACTION_ERROR_MESSAGE =
  "Không cập nhật được tồn kho. Vui lòng thử lại.";

export type StockFormField = "variantId" | "quantity" | "counted" | "note";

export type StockFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<StockFormField, string>>;
  /** Dữ liệu đã gõ, trả lại khi lỗi vì React tự xóa form sau mỗi lần gửi. */
  values?: Partial<Record<StockFormField, string>>;
};

export const INITIAL_STOCK_FORM_STATE: StockFormState = { status: "idle" };

function integerField(options: {
  requiredMessage: string;
  invalidMessage: string;
  min: number;
  max: number;
  minMessage: string;
  maxMessage: string;
}) {
  return z
    .string()
    .trim()
    .min(1, options.requiredMessage)
    .regex(/^\d+$/, options.invalidMessage)
    .transform((value) => Number(value))
    .pipe(
      z
        .number()
        .int()
        .min(options.min, options.minMessage)
        .max(options.max, options.maxMessage),
    );
}

export const restockSchema = z.strictObject({
  variantId: z.uuid("Biến thể không hợp lệ."),
  quantity: integerField({
    requiredMessage: "Nhập số lượng nhập hàng.",
    invalidMessage: "Số lượng nhập phải là số nguyên dương.",
    min: 1,
    max: RESTOCK_MAX_QUANTITY,
    minMessage: "Số lượng nhập phải từ 1 trở lên.",
    maxMessage: "Số lượng nhập tối đa 1.000.000.",
  }),
  note: z
    .string()
    .trim()
    .max(NOTE_MAX_LENGTH, `Ghi chú tối đa ${NOTE_MAX_LENGTH} ký tự.`),
});

export type RestockInput = z.infer<typeof restockSchema>;

export const stocktakeSchema = z.strictObject({
  variantId: z.uuid("Biến thể không hợp lệ."),
  counted: integerField({
    requiredMessage: "Nhập số đếm thực tế trên kệ.",
    invalidMessage: "Số đếm phải là số nguyên không âm.",
    min: 0,
    max: STOCKTAKE_MAX_COUNTED,
    minMessage: "Số đếm không được âm.",
    maxMessage: "Số đếm quá lớn.",
  }),
  note: z
    .string()
    .trim()
    .min(1, "Cần ghi lý do kiểm kho.")
    .max(NOTE_MAX_LENGTH, `Lý do kiểm kho tối đa ${NOTE_MAX_LENGTH} ký tự.`),
});

export type StocktakeInput = z.infer<typeof stocktakeSchema>;

export const restockResultSchema = z.object({
  variant_id: z.uuid(),
  stock: z.number().int().min(0),
  reserved: z.number().int().min(0),
  quantity: z.number().int().min(1),
  move_id: z.number().int(),
  reason: z.literal("nhap_hang"),
  note: z.string().nullable(),
  created_by: z.uuid(),
  created_at: z.string().min(1),
});

export type RestockResult = z.infer<typeof restockResultSchema>;

export const stocktakeResultSchema = z.object({
  variant_id: z.uuid(),
  stock: z.number().int().min(0),
  reserved: z.number().int().min(0),
  counted: z.number().int().min(0),
  previous_stock: z.number().int().min(0),
  delta: z.number().int(),
  changed: z.boolean(),
  move_id: z.number().int().nullable(),
  reason: z.literal("kiem_kho"),
  note: z.string(),
  created_by: z.uuid(),
  created_at: z.string().min(1).nullable(),
});

export type StocktakeResult = z.infer<typeof stocktakeResultSchema>;

export function stockFieldErrors(
  error: z.ZodError,
): Partial<Record<StockFormField, string>> {
  const fields: Partial<Record<StockFormField, string>> = {};

  for (const issue of error.issues) {
    const key = issue.path[0];
    if (
      (key === "variantId" ||
        key === "quantity" ||
        key === "counted" ||
        key === "note") &&
      !fields[key]
    ) {
      fields[key] = issue.message;
    }
  }

  return fields;
}

const SAFE_DB_ERROR_MARKERS = [
  "Không tìm thấy biến thể",
  "Số đếm trên kệ",
  "Số đếm trên kệ không hợp lệ",
  "Số lượng nhập hàng không hợp lệ",
  "Ghi chú tối đa",
  "Lý do kiểm kho tối đa",
  "Cần ghi lý do kiểm kho",
  "Tồn kho vượt giới hạn",
  "Món có số seri chỉ có đúng một cái",
  "Người thực hiện không có quyền quản trị",
] as const;

/** Chỉ hiển thị lỗi nghiệp vụ đã biết từ hàm SQL, tránh lộ chi tiết database. */
export function stockErrorMessage(message: string | null | undefined): string {
  if (
    message &&
    SAFE_DB_ERROR_MARKERS.some((marker) => message.includes(marker))
  ) {
    return message;
  }
  return STOCK_ACTION_ERROR_MESSAGE;
}

export type RawSearchParams = Record<string, string | string[] | undefined>;

export type WarehouseFilters = {
  q: string;
  page: number;
  variantId: string | null;
  historyPage: number;
};

function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** Bỏ ký tự điều khiển và ký tự đặc biệt của bộ lọc PostgREST để tìm an toàn. */
export function sanitizeSearchQuery(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[%_*,()\\"]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function parsePageNumber(
  value: string | string[] | undefined,
): number {
  const text = firstValue(value).trim();
  if (!/^[1-9]\d{0,3}$/.test(text)) return 1;
  const page = Number(text);
  return Number.isSafeInteger(page) && page >= 1 && page <= 9999 ? page : 1;
}

export function parseWarehouseFilters(raw: RawSearchParams): WarehouseFilters {
  const rawVariant = firstValue(raw["bien-the"]).trim();
  const variant = z.uuid().safeParse(rawVariant);

  return {
    q: sanitizeSearchQuery(firstValue(raw.q)),
    page: parsePageNumber(raw.trang),
    variantId: variant.success ? variant.data : null,
    historyPage: parsePageNumber(raw["trang-lich-su"]),
  };
}

export function warehouseHref(
  filters: WarehouseFilters,
  overrides: Partial<WarehouseFilters> = {},
): string {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();

  if (merged.q) params.set("q", merged.q);
  if (merged.page > 1) params.set("trang", String(merged.page));
  if (merged.variantId) params.set("bien-the", merged.variantId);
  if (merged.historyPage > 1) {
    params.set("trang-lich-su", String(merged.historyPage));
  }

  const query = params.toString();
  return query ? `/admin/kho?${query}` : "/admin/kho";
}

export function isOutOfStock(stock: number): boolean {
  return stock <= 0;
}

export function isLowStock(stock: number): boolean {
  return stock <= LOW_STOCK_THRESHOLD;
}

export const stockMoveReasonSchema = z.enum([
  "dat_hang",
  "het_han",
  "huy_don",
  "nhap_hang",
  "kiem_kho",
  "doi_tra",
]);

const productSummarySchema = z.object({
  name: z.string(),
});

const variantQueryRowSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  sku: z.string(),
  stock: z.number().int().min(0),
  reserved: z.number().int().min(0),
  is_active: z.boolean(),
  products: productSummarySchema.nullable(),
});

export type WarehouseVariant = {
  id: string;
  name: string;
  sku: string;
  productName: string;
  stock: number;
  reserved: number;
  isActive: boolean;
};

function toWarehouseVariant(
  row: z.infer<typeof variantQueryRowSchema>,
): WarehouseVariant {
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    productName: row.products?.name ?? "Không rõ sản phẩm",
    stock: row.stock,
    reserved: row.reserved,
    isActive: row.is_active,
  };
}

const stockMoveRowSchema = z.object({
  id: z.number().int(),
  order_id: z.uuid().nullable(),
  quantity: z.number().int(),
  reason: stockMoveReasonSchema,
  note: z.string().nullable(),
  created_by: z.uuid().nullable(),
  created_at: z.string().min(1),
});

export type StockMove = {
  id: number;
  orderId: string | null;
  quantity: number;
  reason: StockMoveReason;
  note: string | null;
  actorName: string;
  createdAt: string;
};

export type WarehouseResult =
  | {
      ok: true;
      variants: WarehouseVariant[];
      total: number;
      totalPages: number;
      lowStock: WarehouseVariant[];
      lowStockTotal: number;
      selectedVariant: WarehouseVariant | null;
      history: StockMove[];
      historyTotal: number;
      historyTotalPages: number;
    }
  | { ok: false; error: string; outOfRange?: boolean };

/** PostgREST trả mã này khi số trang vượt quá trang cuối. */
const OUT_OF_RANGE_CODE = "PGRST103";
const PRODUCT_MATCH_LIMIT = 100;

const VARIANT_SELECT =
  "id, name, sku, stock, reserved, is_active, products(name)";

async function resolveActorNames(
  service: AuthClient,
  ids: string[],
): Promise<Map<string, string>> {
  // shortcut: tra tên người làm theo từng tài khoản trong một trang lịch sử (tối đa 10); sửa khi cần tra cứu hàng loạt hoặc lưu sẵn tên người làm.
  const names = new Map<string, string>();

  await Promise.all(
    ids.map(async (id) => {
      try {
        const { data, error } = await service.auth.admin.getUserById(id);
        if (error || !data.user) return;
        names.set(id, getAdminDisplayName(data.user));
      } catch {
        // Không lấy được tên người làm thì hiển thị nhãn chung.
      }
    }),
  );

  return names;
}

/**
 * Kiểm vai trò xong mới khởi tạo service client để đọc kho và lịch sử tồn.
 * Phân trang bằng range/count của PostgREST, không tải cả bảng về trình duyệt.
 */
export async function loadWarehouse(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  filters: WarehouseFilters,
): Promise<WarehouseResult> {
  await requireAdminAccess(supabase);

  const service = getServiceClient();
  const from = (filters.page - 1) * VARIANTS_PAGE_SIZE;

  let variantQuery = service
    .from("variants")
    .select(VARIANT_SELECT, { count: "exact" })
    .order("name", { ascending: true })
    .order("id", { ascending: true })
    .range(from, from + VARIANTS_PAGE_SIZE - 1);

  if (filters.q) {
    // shortcut: chỉ lấy 100 sản phẩm đầu khớp tên; sửa bằng hàm SQL khi từ khóa ngắn khớp nhiều hơn.
    const { data: products, error } = await service
      .from("products")
      .select("id")
      .ilike("name", `%${filters.q}%`)
      .order("name")
      .limit(PRODUCT_MATCH_LIMIT);

    if (error) {
      return { ok: false, error: WAREHOUSE_ERROR_MESSAGE };
    }

    const conditions = [
      `name.ilike.%${filters.q}%`,
      `sku.ilike.%${filters.q}%`,
    ];
    if (products.length > 0) {
      conditions.push(
        `product_id.in.(${products.map((product) => product.id).join(",")})`,
      );
    }
    variantQuery = variantQuery.or(conditions.join(","));
  }

  const [variantsResult, lowStockResult] = await Promise.all([
    variantQuery,
    service
      .from("variants")
      .select(VARIANT_SELECT, { count: "exact" })
      .lte("stock", LOW_STOCK_THRESHOLD)
      .order("stock", { ascending: true })
      .order("name", { ascending: true })
      .limit(LOW_STOCK_LIMIT),
  ]);

  if (variantsResult.error || lowStockResult.error) {
    return {
      ok: false,
      error: WAREHOUSE_ERROR_MESSAGE,
      outOfRange: variantsResult.error?.code === OUT_OF_RANGE_CODE,
    };
  }

  const parsedVariants = z
    .array(variantQueryRowSchema)
    .safeParse(variantsResult.data ?? []);
  const parsedLowStock = z
    .array(variantQueryRowSchema)
    .safeParse(lowStockResult.data ?? []);

  if (!parsedVariants.success || !parsedLowStock.success) {
    return { ok: false, error: WAREHOUSE_ERROR_MESSAGE };
  }

  const variants = parsedVariants.data.map(toWarehouseVariant);
  const lowStock = parsedLowStock.data.map(toWarehouseVariant);
  const total = variantsResult.count ?? variants.length;
  const lowStockTotal = lowStockResult.count ?? lowStock.length;

  let selectedVariant: WarehouseVariant | null = null;
  if (filters.variantId) {
    const { data, error } = await service
      .from("variants")
      .select(VARIANT_SELECT)
      .eq("id", filters.variantId)
      .maybeSingle();

    if (error) {
      return { ok: false, error: WAREHOUSE_ERROR_MESSAGE };
    }

    if (data) {
      const parsed = variantQueryRowSchema.safeParse(data);
      if (!parsed.success) {
        return { ok: false, error: WAREHOUSE_ERROR_MESSAGE };
      }
      selectedVariant = toWarehouseVariant(parsed.data);
    }
  }

  let history: StockMove[] = [];
  let historyTotal = 0;

  if (selectedVariant) {
    const historyFrom = (filters.historyPage - 1) * HISTORY_PAGE_SIZE;
    const { data, error, count } = await service
      .from("stock_moves")
      .select(
        "id, order_id, quantity, reason, note, created_by, created_at",
        { count: "exact" },
      )
      .eq("variant_id", selectedVariant.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(historyFrom, historyFrom + HISTORY_PAGE_SIZE - 1);

    if (error) {
      return {
        ok: false,
        error: WAREHOUSE_ERROR_MESSAGE,
        outOfRange: error.code === OUT_OF_RANGE_CODE,
      };
    }

    const parsed = z.array(stockMoveRowSchema).safeParse(data ?? []);
    if (!parsed.success) {
      return { ok: false, error: WAREHOUSE_ERROR_MESSAGE };
    }

    historyTotal = count ?? parsed.data.length;
    const actorIds = [
      ...new Set(
        parsed.data
          .map((row) => row.created_by)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const actorNames = await resolveActorNames(service, actorIds);

    history = parsed.data.map((row) => ({
      id: row.id,
      orderId: row.order_id,
      quantity: row.quantity,
      reason: row.reason,
      note: row.note,
      createdAt: row.created_at,
      actorName: row.created_by
        ? (actorNames.get(row.created_by) ?? ACTOR_MISSING_LABEL)
        : ACTOR_SYSTEM_LABEL,
    }));
  }

  return {
    ok: true,
    variants,
    total,
    totalPages: Math.max(1, Math.ceil(total / VARIANTS_PAGE_SIZE)),
    lowStock,
    lowStockTotal,
    selectedVariant,
    history,
    historyTotal,
    historyTotalPages: Math.max(1, Math.ceil(historyTotal / HISTORY_PAGE_SIZE)),
  };
}
