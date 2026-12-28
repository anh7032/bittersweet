"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./product.module.css";
import { formatVnd } from "@/lib/money";
import { MAX_CART_LINES, setQuantity } from "@/lib/cart";
import type { ProductVariant } from "@/lib/products";
import { saveCart, useCart } from "@/lib/use-cart";

type AddToCartProps = {
  variant: ProductVariant;
  /** Phần còn lại của trang; thanh mua dính ở đáy màn hình cho tới hết phần này. */
  children?: ReactNode;
};

export function AddToCart({ variant, children }: AddToCartProps) {
  const items = useCart() ?? [];
  const [message, setMessage] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [scrolledPast, setScrolledPast] = useState(false);
  const inStock = variant.stock > 0;

  // Nút chính trôi lên khỏi màn hình thì mới hiện thanh mua ở đáy.
  useEffect(() => {
    if (!buttonRef.current) return;
    // 72px là phần đầu trang dính che mất.
    const watcher = new IntersectionObserver(
      ([entry]) =>
        setScrolledPast(!entry.isIntersecting && entry.boundingClientRect.top < 72),
      { rootMargin: "-72px 0px 0px" },
    );
    watcher.observe(buttonRef.current);
    return () => watcher.disconnect();
  }, []);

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
    <>
      <div className={styles.buy}>
        <button
          ref={buttonRef}
          type="button"
          className={styles.buyButton}
          disabled={!inStock}
          onClick={add}
        >
          {inStock ? "Thêm vào giỏ" : "Hết hàng"}
        </button>
        <p role="status" className={styles.buyStatus}>
          {message ? (
            <>
              {message} <Link href="/gio-hang">Xem giỏ hàng</Link>
            </>
          ) : null}
        </p>
      </div>
      {children}
      {inStock && scrolledPast ? (
        <div className={styles.buyBar}>
          <span>
            <span className={`price ${styles.buyBarPrice}`}>{formatVnd(variant.price)}</span>
            {inCart > 0 ? <Link href="/gio-hang">Giỏ có {inCart}</Link> : null}
          </span>
          <button type="button" className={styles.buyButton} onClick={add}>
            Thêm vào giỏ
          </button>
        </div>
      ) : null}
    </>
  );
}
