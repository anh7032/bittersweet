"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./product.module.css";
import { MAX_CART_LINES, setQuantity } from "@/lib/cart";
import type { ProductVariant } from "@/lib/products";
import { saveCart, useCart } from "@/lib/use-cart";

export function AddToCart({ variant }: { variant: ProductVariant }) {
  const items = useCart() ?? [];
  const [message, setMessage] = useState<string | null>(null);
  const inCart =
    items.find((item) => item.variantId === variant.id)?.quantity ?? 0;

  function add() {
    if (inCart >= variant.stock) {
      setMessage(`Giỏ đã có đủ ${variant.stock} món còn lại.`);
    } else if (inCart === 0 && items.length >= MAX_CART_LINES) {
      setMessage(`Giỏ chứa tối đa ${MAX_CART_LINES} loại. Bạn bỏ bớt rồi thêm lại nhé.`);
    } else if (saveCart(setQuantity(items, variant, inCart + 1))) {
      setMessage(`Đã thêm vào giỏ, đang có ${inCart + 1}.`);
    } else {
      setMessage("Trình duyệt đang chặn lưu giỏ. Bạn tắt chế độ ẩn danh rồi thử lại.");
    }
  }

  return (
    <div className={styles.buy}>
      <button
        type="button"
        className={styles.buyButton}
        disabled={variant.stock <= 0}
        onClick={add}
      >
        {variant.stock > 0 ? "Thêm vào giỏ" : "Hết hàng"}
      </button>
      <p role="status" className={styles.buyStatus}>
        {message ? (
          <>
            {message} <Link href="/gio-hang">Xem giỏ hàng</Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
