import { useMemo, useSyncExternalStore } from "react";

/** Giỏ nằm ở máy khách, chỉ giữ mã phiên bản và số lượng. Giá và tồn luôn đọc lại từ server. */
export type CartItem = {
  variantId: string;
  quantity: number;
  /** Giá khách thấy lúc thêm, chỉ dùng để báo giá đã đổi, không dùng để tính tiền. */
  seenPrice: number;
};

export type CartVariant = {
  id: string;
  name: string;
  price: number;
  stock: number;
  productName: string;
  productSlug: string;
  image: { url: string; alt: string } | null;
};

export const MAX_CART_LINES = 50;

const STORAGE_KEY = "bittersweet-gio-hang";
const CHANGE_EVENT = "bittersweet-gio-hang";

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.variantId === "string" &&
    Number.isSafeInteger(item.quantity) &&
    (item.quantity as number) > 0 &&
    Number.isSafeInteger(item.seenPrice)
  );
}

/** Dữ liệu trong trình duyệt ai cũng sửa được: dòng nào hỏng hoặc trùng thì bỏ. */
export function parseCart(raw: string | null): CartItem[] {
  try {
    const value: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    return value
      .filter(isCartItem)
      .filter((item) => !seen.has(item.variantId) && seen.add(item.variantId))
      .slice(0, MAX_CART_LINES);
  } catch {
    return [];
  }
}

/** Đặt số lượng cho một phiên bản, luôn nằm trong khoảng 1 đến số còn lại. */
export function setQuantity(
  items: CartItem[],
  variant: Pick<CartVariant, "id" | "price" | "stock">,
  quantity: number,
): CartItem[] {
  const next = {
    variantId: variant.id,
    quantity: Math.max(1, Math.min(quantity, variant.stock)),
    seenPrice: variant.price,
  };
  return items.some((item) => item.variantId === variant.id)
    ? items.map((item) => (item.variantId === variant.id ? next : item))
    : [...items, next];
}

export type CartLine = CartItem & {
  variant: CartVariant | null;
  /** Lý do chưa đặt được dòng này, null là đặt được. */
  problem: "unavailable" | "sold_out" | "too_many" | null;
  priceChanged: boolean;
};

/** Ghép giỏ với giá và tồn từ server. Tổng tiền chỉ cộng các dòng đặt được. */
export function priceCart(items: CartItem[], variants: CartVariant[]) {
  const byId = new Map(variants.map((variant) => [variant.id, variant]));
  const lines = items.map((item): CartLine => {
    const variant = byId.get(item.variantId) ?? null;
    return {
      ...item,
      variant,
      problem: !variant
        ? "unavailable"
        : variant.stock <= 0
          ? "sold_out"
          : item.quantity > variant.stock
            ? "too_many"
            : null,
      priceChanged: variant !== null && variant.price !== item.seenPrice,
    };
  });

  return {
    lines,
    total: lines.reduce(
      (sum, line) =>
        line.variant && !line.problem
          ? sum + line.variant.price * line.quantity
          : sum,
      0,
    ),
  };
}

function readRaw(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Trả về false khi trình duyệt chặn lưu dữ liệu. */
export function saveCart(items: CartItem[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return true;
}

function subscribe(onChange: () => void) {
  // "storage" báo khi giỏ đổi ở tab khác, sự kiện riêng báo trong cùng tab.
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** null khi trang vừa dựng ở server, chưa đọc được giỏ. */
export function useCart(): CartItem[] | null {
  const raw = useSyncExternalStore<string | null>(
    subscribe,
    readRaw,
    () => null,
  );
  return useMemo(() => (raw === null ? null : parseCart(raw)), [raw]);
}
