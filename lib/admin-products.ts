import { z } from "zod";
import { requireAdminAccess } from "./admin";
import { MEDIA_BUCKET, mediaPathFromPublicUrl } from "./media";
import type { Database } from "./database.types";
import { toShipSize, type ShipSize } from "./shipping";
import type { AuthClient } from "./supabase/server";
import { toUnit, type Unit } from "./units";

export type ProductStatus = Database["public"]["Enums"]["product_status"];

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  draft: "Bản nháp",
  published: "Đang bán",
  archived: "Đã ẩn",
};

export const PAGE_SIZE = 20;
export const MAX_PRICE_VND = 2_000_000_000;

export const INVALID_PRICE_MESSAGE =
  "Giá phải là số nguyên đồng không âm (ví dụ: 2900000).";
export const PRICE_TOO_LARGE_MESSAGE =
  "Giá tối đa 2.000.000.000 ₫.";
export const PRODUCT_HAS_ORDERS_DELETE_MESSAGE =
  "Sản phẩm đã có đơn hàng hoặc lịch sử kho nên không thể xóa. Hãy ẩn sản phẩm để ngừng bán.";
export const VARIANT_HAS_ORDERS_DELETE_MESSAGE =
  "Biến thể đã có đơn hàng hoặc lịch sử kho nên không thể xóa. Hãy ẩn biến thể để ngừng bán.";
export const PRODUCTS_LOAD_ERROR_MESSAGE =
  "Không tải được danh sách sản phẩm. Vui lòng thử lại.";
export const PRODUCT_SAVE_ERROR_MESSAGE =
  "Không lưu được sản phẩm. Vui lòng kiểm tra lại và thử lại.";
export const VARIANT_SAVE_ERROR_MESSAGE =
  "Không lưu được biến thể. Vui lòng kiểm tra lại và thử lại.";
export const GENERIC_ACTION_ERROR_MESSAGE =
  "Không thực hiện được thao tác. Vui lòng thử lại.";

export function slugifyVietnamese(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160);
}

/** Chỉ nhận số nguyên đồng không âm (chuỗi chỉ gồm chữ số). */
export function parseVndInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 0) {
    return null;
  }
  return value;
}

/** Loại bỏ ký tự điều khiển bộ lọc PostgREST khi tìm theo ilike. */
export function sanitizeSearchTerm(raw: string): string {
  return raw
    .trim()
    .slice(0, 100)
    .replace(/[\\%_(),."']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const priceSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx): number => {
    if (typeof val === "number") {
      if (!Number.isSafeInteger(val) || val < 0) {
        ctx.addIssue({ code: "custom", message: INVALID_PRICE_MESSAGE });
        return z.NEVER;
      }
      if (val > MAX_PRICE_VND) {
        ctx.addIssue({ code: "custom", message: PRICE_TOO_LARGE_MESSAGE });
        return z.NEVER;
      }
      return val;
    }

    const parsed = parseVndInteger(val);
    if (parsed === null) {
      ctx.addIssue({ code: "custom", message: INVALID_PRICE_MESSAGE });
      return z.NEVER;
    }
    if (parsed > MAX_PRICE_VND) {
      ctx.addIssue({ code: "custom", message: PRICE_TOO_LARGE_MESSAGE });
      return z.NEVER;
    }
    return parsed;
  });

const optionalUuidSchema = z
  .string()
  .trim()
  .transform((val) => (val === "" ? null : val))
  .refine(
    (val) => val === null || z.uuid().safeParse(val).success,
    "Mã không hợp lệ.",
  );

const slugSchema = z
  .string()
  .trim()
  .max(160, "Đường dẫn tối đa 160 ký tự.")
  .refine(
    (val) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(val),
    "Đường dẫn chỉ gồm chữ thường không dấu, số và dấu gạch ngang.",
  );

export const productStatusSchema = z.enum(["draft", "published", "archived"]);

export const productListQuerySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z.enum(["all", "draft", "published", "archived"]).catch("all"),
  page: z.coerce.number().int().min(1).max(100_000).catch(1),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const productInputSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, "Nhập tên sản phẩm.")
    .max(160, "Tên sản phẩm tối đa 160 ký tự."),
  slug: z.string().trim().max(160).default(""),
  categoryId: z.uuid("Chọn danh mục."),
  brandId: optionalUuidSchema.default(null),
  description: z
    .string()
    .trim()
    .max(5000, "Mô tả tối đa 5.000 ký tự.")
    .transform((val) => (val === "" ? null : val))
    .default(null),
  price: priceSchema,
  shipSize: z
    .enum(["nho", "vua", "lon", "cong_kenh"], "Chọn cỡ giao hàng.")
    .default("cong_kenh"),
  status: productStatusSchema.default("draft"),
});

export const productValidatedSchema = productInputSchema.transform(
  (data, ctx) => {
    const resolvedSlug = data.slug || slugifyVietnamese(data.name);
    const slugCheck = slugSchema.safeParse(resolvedSlug);
    if (!slugCheck.success) {
      ctx.addIssue({
        code: "custom",
        path: ["slug"],
        message: slugCheck.error.issues[0]?.message ?? "Đường dẫn không hợp lệ.",
      });
      return z.NEVER;
    }
    return { ...data, slug: slugCheck.data };
  },
);

const optionalShortText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} tối đa ${max} ký tự.`)
    .transform((val) => (val === "" ? null : val))
    .default(null);

export const variantCreateSchema = z.strictObject({
  productId: z.uuid("Mã sản phẩm không hợp lệ."),
  name: z
    .string()
    .trim()
    .min(1, "Nhập tên biến thể.")
    .max(120, "Tên biến thể tối đa 120 ký tự."),
  sku: z
    .string()
    .trim()
    .min(1, "Nhập mã SKU.")
    .max(80, "Mã SKU tối đa 80 ký tự.")
    .refine(
      (val) => /^[A-Za-z0-9._-]+$/.test(val),
      "SKU chỉ gồm chữ không dấu, số và ký tự . _ -.",
    )
    .transform((val) => val.toUpperCase()),
  color: optionalShortText(60, "Màu"),
  size: optionalShortText(60, "Cỡ"),
  price: priceSchema,
  isActive: z.boolean().default(true),
});

export const variantUpdateSchema = z.strictObject({
  productId: z.uuid("Mã sản phẩm không hợp lệ."),
  variantId: z.uuid("Mã biến thể không hợp lệ."),
  name: z
    .string()
    .trim()
    .min(1, "Nhập tên biến thể.")
    .max(120, "Tên biến thể tối đa 120 ký tự."),
  sku: z
    .string()
    .trim()
    .min(1, "Nhập mã SKU.")
    .max(80, "Mã SKU tối đa 80 ký tự.")
    .refine(
      (val) => /^[A-Za-z0-9._-]+$/.test(val),
      "SKU chỉ gồm chữ không dấu, số và ký tự . _ -.",
    )
    .transform((val) => val.toUpperCase()),
  color: optionalShortText(60, "Màu"),
  size: optionalShortText(60, "Cỡ"),
  price: priceSchema,
  isActive: z.boolean().default(true),
});

export type ProductFormValues = {
  name: string;
  slug: string;
  categoryId: string;
  brandId: string;
  description: string;
  price: string;
  shipSize: ShipSize | "";
  status: ProductStatus;
};

export type ProductFormField = keyof ProductFormValues;

export type ProductFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<ProductFormField, string>>;
  values?: ProductFormValues;
};

export type VariantFormValues = {
  name: string;
  sku: string;
  color: string;
  size: string;
  price: string;
  isActive: boolean;
};

export type VariantFormField = keyof VariantFormValues;

export type VariantFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<VariantFormField, string>>;
  values?: VariantFormValues;
  /** Tăng dần mỗi lần thêm biến thể thành công để xóa trắng form thêm mới. */
  resetKey?: number;
};

export type CategoryOption = { id: string; name: string };
export type BrandOption = { id: string; name: string };

export type AdminProductListItem = {
  id: string;
  name: string;
  slug: string;
  price: number;
  status: ProductStatus;
  categoryName: string;
  updatedAt: string;
};

export type AdminProductListResult =
  | {
      ok: true;
      items: AdminProductListItem[];
      total: number;
      page: number;
      totalPages: number;
      query: ProductListQuery;
    }
  | { ok: false; error: string; query: ProductListQuery };

export type AdminVariantItem = {
  id: string;
  name: string;
  sku: string;
  color: string | null;
  size: string | null;
  price: number;
  stock: number;
  reserved: number;
  isActive: boolean;
  hasOrders: boolean;
  unit: Unit | null;
};

export type AdminProductDetail = {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  brandId: string | null;
  description: string | null;
  price: number;
  shipSize: ShipSize;
  status: ProductStatus;
  categoryName: string;
  brandName: string | null;
  variants: AdminVariantItem[];
  hasOrders: boolean;
};

export type AdminProductDetailResult =
  | {
      ok: true;
      product: AdminProductDetail;
      categories: CategoryOption[];
      brands: BrandOption[];
    }
  | { ok: false; notFound: boolean; error: string };

export type MutationResult =
  | { ok: true; id?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function collectFieldErrors<T extends string>(
  error: z.ZodError,
): Partial<Record<T, string>> {
  const result: Partial<Record<T, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !result[key as T]) {
      result[key as T] = issue.message;
    }
  }
  return result;
}

export async function getAdminProductFormOptions(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
): Promise<{
  ok: true;
  categories: CategoryOption[];
  brands: BrandOption[];
} | { ok: false; error: string }> {
  await requireAdminAccess(supabase);

  const service = getServiceClient();
  const [categoriesRes, brandsRes] = await Promise.all([
    service
      .from("categories")
      .select("id, name")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    service.from("brands").select("id, name").order("name", { ascending: true }),
  ]);

  if (categoriesRes.error || brandsRes.error) {
    return {
      ok: false,
      error: "Không tải được danh mục và hãng. Vui lòng thử lại.",
    };
  }

  return {
    ok: true,
    categories: categoriesRes.data ?? [],
    brands: brandsRes.data ?? [],
  };
}

export async function listAdminProducts(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawQuery: { q?: unknown; status?: unknown; page?: unknown },
): Promise<AdminProductListResult> {
  await requireAdminAccess(supabase);

  const query = productListQuerySchema.parse(rawQuery);
  const service = getServiceClient();
  const from = (query.page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let builder = service
    .from("products")
    .select("id, name, slug, price, status, updated_at, categories(name)", {
      count: "exact",
    });

  if (query.status !== "all") {
    builder = builder.eq("status", query.status);
  }

  const safeTerm = sanitizeSearchTerm(query.q);
  if (safeTerm) {
    const slugTerm = slugifyVietnamese(safeTerm);
    if (slugTerm && slugTerm !== safeTerm.toLowerCase()) {
      builder = builder.or(
        `name.ilike.%${safeTerm}%,slug.ilike.%${safeTerm}%,slug.ilike.%${slugTerm}%`,
      );
    } else {
      builder = builder.or(`name.ilike.%${safeTerm}%,slug.ilike.%${safeTerm}%`);
    }
  }

  const { data, error, count } = await builder
    .order("updated_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

  // Trang vượt quá trang cuối (ví dụ sau khi xóa bớt sản phẩm): quay về trang 1.
  if (error?.code === "PGRST103" && query.page > 1) {
    return listAdminProducts(supabase, getServiceClient, {
      ...rawQuery,
      page: 1,
    });
  }

  if (error) {
    return { ok: false, error: PRODUCTS_LOAD_ERROR_MESSAGE, query };
  }

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items: AdminProductListItem[] = (data ?? []).map((row) => {
    const category = row.categories as { name: string } | null;
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      price: row.price,
      status: row.status,
      categoryName: category?.name ?? "Chưa phân loại",
      updatedAt: row.updated_at,
    };
  });

  return {
    ok: true,
    items,
    total,
    page: query.page,
    totalPages,
    query,
  };
}

export async function getAdminProductDetail(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
): Promise<AdminProductDetailResult> {
  await requireAdminAccess(supabase);

  const idCheck = z.uuid().safeParse(rawProductId);
  if (!idCheck.success) {
    return { ok: false, notFound: true, error: "Không tìm thấy sản phẩm." };
  }

  const service = getServiceClient();
  const [productRes, variantsRes, options] = await Promise.all([
    service
      .from("products")
      .select(
        "id, name, slug, category_id, brand_id, description, price, ship_size, status, categories(name), brands(name)",
      )
      .eq("id", idCheck.data)
      .maybeSingle(),
    service
      .from("variants")
      .select(
        "id, name, sku, color, size, price, stock, reserved, is_active, created_at, units(serial, weight_grams, condition)",
      )
      .eq("product_id", idCheck.data)
      .order("created_at", { ascending: true }),
    getAdminProductFormOptions(supabase, () => service),
  ]);

  if (productRes.error || variantsRes.error || !options.ok) {
    return {
      ok: false,
      notFound: false,
      error: "Không tải được thông tin sản phẩm. Vui lòng thử lại.",
    };
  }

  if (!productRes.data) {
    return { ok: false, notFound: true, error: "Không tìm thấy sản phẩm." };
  }

  const rawVariants = variantsRes.data ?? [];
  const variantIds = rawVariants.map((v) => v.id);
  const orderedVariantIds = new Set<string>();

  if (variantIds.length > 0) {
    const { data: orderedRows, error: orderedError } = await service
      .from("order_items")
      .select("variant_id")
      .in("variant_id", variantIds);

    if (orderedError) {
      return {
        ok: false,
        notFound: false,
        error: "Không kiểm tra được lịch sử đơn hàng của sản phẩm.",
      };
    }

    for (const row of orderedRows ?? []) {
      orderedVariantIds.add(row.variant_id);
    }
  }

  const variants: AdminVariantItem[] = rawVariants.map((v) => ({
    id: v.id,
    name: v.name,
    sku: v.sku,
    color: v.color,
    size: v.size,
    price: v.price,
    stock: v.stock,
    reserved: v.reserved,
    isActive: v.is_active,
    hasOrders: orderedVariantIds.has(v.id),
    unit: toUnit(v.units),
  }));

  const p = productRes.data;
  const category = p.categories as { name: string } | null;
  const brand = p.brands as { name: string } | null;

  return {
    ok: true,
    product: {
      id: p.id,
      name: p.name,
      slug: p.slug,
      categoryId: p.category_id,
      brandId: p.brand_id,
      description: p.description,
      price: p.price,
      shipSize: toShipSize(p.ship_size),
      status: p.status,
      categoryName: category?.name ?? "Chưa phân loại",
      brandName: brand?.name ?? null,
      variants,
      hasOrders: orderedVariantIds.size > 0,
    },
    categories: options.categories,
    brands: options.brands,
  };
}

export async function createAdminProduct(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  input: unknown,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const parsed = productValidatedSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Kiểm tra lại thông tin sản phẩm.",
      fieldErrors: collectFieldErrors<ProductFormField>(parsed.error),
    };
  }

  const service = getServiceClient();
  const { data, error } = await service
    .from("products")
    .insert({
      name: parsed.data.name,
      slug: parsed.data.slug,
      category_id: parsed.data.categoryId,
      brand_id: parsed.data.brandId,
      description: parsed.data.description,
      price: parsed.data.price,
      ship_size: parsed.data.shipSize,
      status: parsed.data.status,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "Đường dẫn (slug) này đã được dùng.",
        fieldErrors: {
          slug: "Đường dẫn này đã tồn tại. Hãy đổi tên hoặc sửa đường dẫn.",
        },
      };
    }
    if (error.code === "23503") {
      return {
        ok: false,
        error: "Danh mục hoặc hãng không hợp lệ.",
        fieldErrors: { categoryId: "Chọn lại danh mục hợp lệ." },
      };
    }
    return { ok: false, error: PRODUCT_SAVE_ERROR_MESSAGE };
  }

  return { ok: true, id: data.id };
}

export async function updateAdminProduct(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
  input: unknown,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const idCheck = z.uuid().safeParse(rawProductId);
  if (!idCheck.success) {
    return { ok: false, error: "Mã sản phẩm không hợp lệ." };
  }

  const parsed = productValidatedSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Kiểm tra lại thông tin sản phẩm.",
      fieldErrors: collectFieldErrors<ProductFormField>(parsed.error),
    };
  }

  const service = getServiceClient();
  const { data, error } = await service
    .from("products")
    .update({
      name: parsed.data.name,
      slug: parsed.data.slug,
      category_id: parsed.data.categoryId,
      brand_id: parsed.data.brandId,
      description: parsed.data.description,
      price: parsed.data.price,
      ship_size: parsed.data.shipSize,
      status: parsed.data.status,
    })
    .eq("id", idCheck.data)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "Đường dẫn (slug) này đã được dùng.",
        fieldErrors: {
          slug: "Đường dẫn này đã tồn tại. Hãy đổi tên hoặc sửa đường dẫn.",
        },
      };
    }
    return { ok: false, error: PRODUCT_SAVE_ERROR_MESSAGE };
  }

  if (!data) {
    return { ok: false, error: "Không tìm thấy sản phẩm." };
  }

  return { ok: true, id: data.id };
}

export async function setAdminProductStatus(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
  rawStatus: unknown,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const idCheck = z.uuid().safeParse(rawProductId);
  const statusCheck = productStatusSchema.safeParse(rawStatus);
  if (!idCheck.success || !statusCheck.success) {
    return { ok: false, error: "Thông tin cập nhật trạng thái không hợp lệ." };
  }

  const service = getServiceClient();
  const { data, error } = await service
    .from("products")
    .update({ status: statusCheck.data })
    .eq("id", idCheck.data)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  return { ok: true, id: data.id };
}

export async function deleteAdminProduct(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const idCheck = z.uuid().safeParse(rawProductId);
  if (!idCheck.success) {
    return { ok: false, error: "Mã sản phẩm không hợp lệ." };
  }

  const service = getServiceClient();

  const { data: variants, error: variantsError } = await service
    .from("variants")
    .select("id")
    .eq("product_id", idCheck.data);

  if (variantsError) {
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  const variantIds = (variants ?? []).map((v) => v.id);
  if (variantIds.length > 0) {
    const { data: orderedRows, error: orderCheckError } = await service
      .from("order_items")
      .select("id")
      .in("variant_id", variantIds)
      .limit(1);

    if (orderCheckError) {
      return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
    }

    if (orderedRows && orderedRows.length > 0) {
      return { ok: false, error: PRODUCT_HAS_ORDERS_DELETE_MESSAGE };
    }
  }

  const { data: mediaRows, error: mediaLoadError } = await service
    .from("media")
    .select("url")
    .eq("product_id", idCheck.data);

  if (mediaLoadError) {
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  const mediaPaths = (mediaRows ?? [])
    .map((row) => mediaPathFromPublicUrl(row.url))
    .filter((path): path is string => path !== null);

  const { error } = await service
    .from("products")
    .delete()
    .eq("id", idCheck.data);

  if (error) {
    if (error.code === "23503") {
      return { ok: false, error: PRODUCT_HAS_ORDERS_DELETE_MESSAGE };
    }
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  // Dòng media đã bị xóa theo cascade; dọn tiếp file trên Storage.
  // shortcut: xóa DB trước rồi mới xóa file, lỗi xóa file không chặn kết quả; cần job dọn file mồ côi khi kho lớn hơn.
  if (mediaPaths.length > 0) {
    await service.storage.from(MEDIA_BUCKET).remove(mediaPaths);
  }

  return { ok: true };
}

export async function createAdminVariant(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  input: unknown,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const parsed = variantCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Kiểm tra lại thông tin biến thể.",
      fieldErrors: collectFieldErrors<VariantFormField>(parsed.error),
    };
  }

  const service = getServiceClient();
  // Biến thể mới luôn khởi tạo tồn bằng 0; nhập/xuất kho thực hiện riêng ở T44.
  const { data, error } = await service
    .from("variants")
    .insert({
      product_id: parsed.data.productId,
      name: parsed.data.name,
      sku: parsed.data.sku,
      color: parsed.data.color,
      size: parsed.data.size,
      price: parsed.data.price,
      is_active: parsed.data.isActive,
      stock: 0,
      reserved: 0,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "Mã SKU này đã tồn tại.",
        fieldErrors: { sku: "Mã SKU này đã tồn tại. Hãy nhập mã khác." },
      };
    }
    return { ok: false, error: VARIANT_SAVE_ERROR_MESSAGE };
  }

  return { ok: true, id: data.id };
}

export async function updateAdminVariant(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  input: unknown,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const parsed = variantUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Kiểm tra lại thông tin biến thể.",
      fieldErrors: collectFieldErrors<VariantFormField>(parsed.error),
    };
  }

  const service = getServiceClient();
  // Tuyệt đối không cập nhật stock hay reserved ở màn hình sản phẩm.
  const { data, error } = await service
    .from("variants")
    .update({
      name: parsed.data.name,
      sku: parsed.data.sku,
      color: parsed.data.color,
      size: parsed.data.size,
      price: parsed.data.price,
      is_active: parsed.data.isActive,
    })
    .eq("id", parsed.data.variantId)
    .eq("product_id", parsed.data.productId)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "Mã SKU này đã tồn tại.",
        fieldErrors: { sku: "Mã SKU này đã tồn tại. Hãy nhập mã khác." },
      };
    }
    return { ok: false, error: VARIANT_SAVE_ERROR_MESSAGE };
  }

  if (!data) {
    return { ok: false, error: "Không tìm thấy biến thể." };
  }

  return { ok: true, id: data.id };
}

export async function setAdminVariantActive(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
  rawVariantId: string,
  rawIsActive: unknown,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const productCheck = z.uuid().safeParse(rawProductId);
  const variantCheck = z.uuid().safeParse(rawVariantId);
  const activeCheck = z.boolean().safeParse(rawIsActive);
  if (!productCheck.success || !variantCheck.success || !activeCheck.success) {
    return { ok: false, error: "Thông tin cập nhật biến thể không hợp lệ." };
  }

  const service = getServiceClient();
  const { data, error } = await service
    .from("variants")
    .update({ is_active: activeCheck.data })
    .eq("id", variantCheck.data)
    .eq("product_id", productCheck.data)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  return { ok: true, id: data.id };
}

export async function deleteAdminVariant(
  supabase: AuthClient,
  getServiceClient: () => AuthClient,
  rawProductId: string,
  rawVariantId: string,
): Promise<MutationResult> {
  await requireAdminAccess(supabase);

  const productCheck = z.uuid().safeParse(rawProductId);
  const variantCheck = z.uuid().safeParse(rawVariantId);
  if (!productCheck.success || !variantCheck.success) {
    return { ok: false, error: "Mã biến thể không hợp lệ." };
  }

  const service = getServiceClient();
  const { data: orderedRows, error: orderCheckError } = await service
    .from("order_items")
    .select("id")
    .eq("variant_id", variantCheck.data)
    .limit(1);

  if (orderCheckError) {
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  if (orderedRows && orderedRows.length > 0) {
    return { ok: false, error: VARIANT_HAS_ORDERS_DELETE_MESSAGE };
  }

  const { data: mediaRows, error: mediaLoadError } = await service
    .from("media")
    .select("url")
    .eq("variant_id", variantCheck.data)
    .eq("product_id", productCheck.data);

  if (mediaLoadError) {
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  const { error } = await service
    .from("variants")
    .delete()
    .eq("id", variantCheck.data)
    .eq("product_id", productCheck.data);

  if (error) {
    if (error.code === "23503") {
      return { ok: false, error: VARIANT_HAS_ORDERS_DELETE_MESSAGE };
    }
    return { ok: false, error: GENERIC_ACTION_ERROR_MESSAGE };
  }

  // Dòng media riêng của biến thể đã xóa theo cascade; dọn tiếp file trên Storage.
  const mediaPaths = mediaRows
    .map((row) => mediaPathFromPublicUrl(row.url))
    .filter((path) => path !== null);
  if (mediaPaths.length > 0) {
    await service.storage.from(MEDIA_BUCKET).remove(mediaPaths);
  }

  return { ok: true };
}
