"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadCartVariantsAction } from "./actions";
import styles from "./cart.module.css";
import {
  priceCart,
  setQuantity,
  type CartItem,
  type CartLine,
  type CartVariant,
} from "@/lib/cart";
import { formatVnd } from "@/lib/money";
import { SHOP } from "@/lib/shop";
import { saveCart, useCart } from "@/lib/use-cart";

export function CartView() {
  const items = useCart();
  const [variants, setVariants] = useState<CartVariant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // Chỉ đọc lại server khi danh sách món đổi, không đọc lại khi đổi số lượng.
  const key = items?.map((item) => item.variantId).join(",");

  useEffect(() => {
    if (!key) return;
    let stale = false;
    loadCartVariantsAction(key.split(","))
      .catch(() => null)
      .then((result) => {
        if (stale) return;
        setFailed(result === null);
        if (result) setVariants(result);
      });
    return () => {
      stale = true;
    };
  }, [key, attempt]);

  if (items?.length === 0) return <EmptyCart />;
  if (failed) {
    return (
      <div className={styles.notice} role="alert">
        <p>Chưa đọc được giá và số còn lại. Giỏ của bạn vẫn còn nguyên.</p>
        <button
          type="button"
          className={styles.primaryAction}
          onClick={() => setAttempt((value) => value + 1)}
        >
          Thử lại
        </button>
      </div>
    );
  }
  if (!items || !variants) {
    return (
      <p role="status" className={styles.notice}>
        Đang tải giỏ hàng…
      </p>
    );
  }
  return <CartContents items={items} variants={variants} />;
}

function EmptyCart() {
  return (
    <div className={styles.notice}>
      <h2 className={styles.heading}>Giỏ đang trống</h2>
      <p>Thêm món bạn thích ở trang sản phẩm, giỏ sẽ giữ lại cho lần sau.</p>
      <Link href="/nhac-cu" className={styles.primaryAction}>
        Xem nhạc cụ
      </Link>
    </div>
  );
}

export function CartContents({
  items,
  variants,
}: {
  items: CartItem[];
  variants: CartVariant[];
}) {
  const { lines, total } = priceCart(items, variants);
  const blocked = lines.some((line) => line.problem);

  return (
    <div className={styles.layout}>
      <ul className={styles.lines}>
        {lines.map((line) => (
          <Line key={line.variantId} line={line} items={items} />
        ))}
      </ul>

      <section className={styles.summary} aria-labelledby="tam-tinh">
        <h2 id="tam-tinh" className={styles.heading}>
          Tạm tính
        </h2>
        <p className={`price ${styles.total}`} aria-live="polite">
          {formatVnd(total)}
        </p>
        <p className={styles.muted}>
          Chưa gồm phí giao. <Link href="/giao-hang">Xem phí giao</Link>
        </p>
        {blocked ? (
          <p className={styles.warning}>
            Có món chưa đặt được nên chưa cộng vào tạm tính. Bạn sửa giỏ rồi đặt
            hàng nhé.
          </p>
        ) : null}
        {blocked ? null : (
          <Link href="/dat-hang" className={styles.primaryAction}>
            Đặt hàng
          </Link>
        )}
        <p className={styles.muted}>
          Cần hỏi thêm, bạn gọi <a href={SHOP.phoneHref}>{SHOP.phone}</a>.
        </p>
      </section>
    </div>
  );
}

function problemText(line: CartLine): string | null {
  switch (line.problem) {
    case "unavailable":
      return "Món này không còn bán. Bạn bỏ khỏi giỏ nhé.";
    case "sold_out":
      return "Đã hết hàng.";
    case "too_many":
      return `Chỉ còn ${line.variant?.stock}. Bạn giảm số lượng nhé.`;
    default:
      return null;
  }
}

function Line({ line, items }: { line: CartLine; items: CartItem[] }) {
  const { variant, quantity } = line;
  const name = variant?.productName ?? "Món không còn bán";
  const problem = problemText(line);

  function change(next: number) {
    if (variant) saveCart(setQuantity(items, variant, next));
  }

  return (
    <li className={styles.line}>
      <div className={styles.frame}>
        {variant?.image ? (
          <Image
            src={variant.image.url}
            alt=""
            width={240}
            height={240}
            unoptimized
            className={styles.image}
          />
        ) : null}
      </div>

      <div className={styles.lineInfo}>
        <h2 className={styles.name}>
          {variant ? (
            <Link href={`/san-pham/${variant.productSlug}`} prefetch={false}>
              {name}
            </Link>
          ) : (
            name
          )}
        </h2>
        {variant ? (
          <p className={styles.muted}>
            {variant.name},{" "}
            <span className="price">{formatVnd(variant.price)}</span>
          </p>
        ) : null}
        {line.priceChanged && variant ? (
          <p className={styles.warning}>
            Giá đã đổi từ {formatVnd(line.seenPrice)} thành{" "}
            {formatVnd(variant.price)}.
          </p>
        ) : null}
        {problem ? <p className={styles.warning}>{problem}</p> : null}

        <div className={styles.controls}>
          {variant && variant.stock > 0 ? (
            <div
              role="group"
              aria-label={`Số lượng ${name}`}
              className={styles.stepper}
            >
              <button
                type="button"
                aria-label="Giảm một"
                disabled={quantity <= 1}
                onClick={() => change(quantity - 1)}
              >
                <StepIcon />
              </button>
              <span aria-live="polite" className="price">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Thêm một"
                disabled={quantity >= variant.stock}
                onClick={() => change(quantity + 1)}
              >
                <StepIcon plus />
              </button>
            </div>
          ) : null}
          <button
            type="button"
            className={styles.remove}
            aria-label={`Bỏ ${name} khỏi giỏ`}
            onClick={() =>
              saveCart(items.filter((item) => item.variantId !== line.variantId))
            }
          >
            Bỏ khỏi giỏ
          </button>
        </div>
      </div>

      {variant && !line.problem ? (
        <p className={`price ${styles.lineTotal}`}>
          {formatVnd(variant.price * quantity)}
        </p>
      ) : null}
    </li>
  );
}

function StepIcon({ plus = false }: { plus?: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      {plus ? <path d="M12 5v14" /> : null}
    </svg>
  );
}
