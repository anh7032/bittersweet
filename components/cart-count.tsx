"use client";

import { useCart } from "@/lib/use-cart";

/** Số món trong giỏ, đặt cạnh chữ "Giỏ hàng" trên menu. */
export function CartCount() {
  const count =
    useCart()?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  return count > 0 ? <span className="price">&nbsp;({count})</span> : null;
}
