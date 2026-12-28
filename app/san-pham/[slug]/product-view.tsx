"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AddToCart } from "./add-to-cart";
import { Credit } from "./credit";
import { Gallery } from "./gallery";
import styles from "./product.module.css";
import { AudioPlayer } from "@/components/audio-player";
import { formatVnd } from "@/lib/money";
import type { ProductDetail, ProductDetailMedia } from "@/lib/products";
import { DEMO_ORDERS } from "@/lib/shop";
import { formatWeight, unitHref } from "@/lib/units";

const LOW_STOCK = 5;

export function stockLabel(stock: number): string {
  if (stock <= 0) return "Hết hàng";
  return stock <= LOW_STOCK ? `Còn ${stock} sản phẩm` : "Còn hàng";
}

type ProductViewProps = {
  product: ProductDetail;
  /** Mã các bản thu có món khác chơi cùng bài. */
  comparable?: string[];
  /** Phần không đổi theo biến thể, dựng sẵn ở server. */
  children: ReactNode;
};

export function ProductView({
  product,
  comparable = [],
  children,
}: ProductViewProps) {
  const { variants } = product;
  // Mở trang là thấy bản còn hàng trước.
  const [selectedId, setSelectedId] = useState(
    () => (variants.find((variant) => variant.stock > 0) ?? variants[0])?.id,
  );
  const selected = variants.find((variant) => variant.id === selectedId);
  // Của riêng phiên bản đang chọn trước, dùng chung sau.
  const forSelected = (media: ProductDetailMedia[]) => [
    ...media.filter((item) => item.variantId === selectedId),
    ...media.filter((item) => item.variantId === null),
  ];
  const unit = selected?.unit;
  const ownImages = product.images.filter(
    (image) => image.variantId === selectedId,
  );
  // Món có seri thì chỉ cho xem ảnh của đúng món đó, chưa chụp mới dùng ảnh chung.
  const images =
    unit && ownImages.length > 0 ? ownImages : forSelected(product.images);
  const sounds = forSelected(product.sounds);
  const details = [
    selected?.color && `Màu: ${selected.color}`,
    selected?.size && `Cỡ: ${selected.size}`,
  ]
    .filter(Boolean)
    .join(". ");

  const rest = (
    <>
      <ul className={styles.policies}>
        <li>
          Phí giao tính theo cỡ hàng và nơi nhận.{" "}
          <Link href="/giao-hang">Xem phí giao</Link>
        </li>
        <li>
          <Link href="/doi-tra">Điều kiện đổi trả</Link> và{" "}
          <Link href="/bao-hanh">bảo hành</Link>
        </li>
      </ul>

      {children}
    </>
  );

  return (
    <div className={styles.layout}>
      <div className={styles.media}>
        <Gallery key={images[0]?.id ?? "trong"} images={images} />
        {unit && ownImages.length === 0 && images.length > 0 ? (
          <p className={styles.sample}>
            Đây là ảnh chung của mẫu, tiệm chưa chụp riêng món này.
          </p>
        ) : null}

        {sounds.length > 0 ? (
          <section className={styles.sounds} aria-labelledby="nghe-thu">
            <h2 id="nghe-thu" className={styles.heading}>
              Nghe thử
            </h2>
            <ul className={styles.soundList}>
              {sounds.map((sound) => (
                <li key={sound.id}>
                  <AudioPlayer src={sound.url} title={sound.alt} />
                  <Credit label="Bản thu" media={sound} />
                  {comparable.includes(sound.id) ? (
                    <Link
                      href={`/nghe-so-sanh?a=${sound.id}`}
                      className={styles.back}
                    >
                      So tiếng với món khác
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <div className={styles.info}>
        {product.brand ? <p className={styles.muted}>{product.brand}</p> : null}
        <h1 className={styles.title}>{product.name}</h1>
        {product.isSample ? (
          <p className={styles.sample}>
            <strong>Hàng mẫu.</strong> Ảnh, giá và số lượng chỉ để chạy thử web,
            tiệm chưa bán món này.
            {DEMO_ORDERS
              ? " Bạn đặt thử được, tiệm không giao hàng và không thu tiền."
              : null}
          </p>
        ) : null}

        <div aria-live="polite" aria-atomic="true">
          <p className={`price ${styles.price}`}>
            {formatVnd(selected?.price ?? product.price)}
          </p>
          <p className={styles.stock}>
            {unit
              ? selected.stock > 0
                ? "Chỉ có đúng một món này"
                : "Món này đã có người đặt"
              : stockLabel(selected?.stock ?? 0)}
          </p>
        </div>

        {variants.length > 1 ? (
          <fieldset className={styles.variants}>
            <legend className={styles.legend}>Chọn phiên bản</legend>
            <div className={styles.options}>
              {variants.map((variant) => (
                <label key={variant.id} className={styles.option}>
                  <input
                    type="radio"
                    name="phien-ban"
                    value={variant.id}
                    checked={variant.id === selectedId}
                    onChange={() => setSelectedId(variant.id)}
                    className={styles.radio}
                  />
                  <span>
                    {variant.name}
                    {variant.stock <= 0 ? " (hết hàng)" : null}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {details ? <p className={styles.muted}>{details}</p> : null}

        {unit ? (
          <section className={styles.block} aria-labelledby="mon-nay">
            <h2 id="mon-nay" className={styles.heading}>
              Món bạn sẽ nhận
            </h2>
            <dl className={styles.specs}>
              <div>
                <dt>Số seri</dt>
                <dd>{unit.serial}</dd>
              </div>
              {unit.weightGrams ? (
                <div>
                  <dt>Cân nặng</dt>
                  <dd>{formatWeight(unit.weightGrams)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Tình trạng</dt>
                <dd className={styles.condition}>{unit.condition}</dd>
              </div>
            </dl>
            {variants.length > 1 ? (
              <Link
                href={unitHref(product.slug, unit.serial)}
                className={styles.back}
              >
                Mở trang riêng của món này
              </Link>
            ) : null}
          </section>
        ) : null}

        {selected ? (
          <AddToCart key={selected.id} variant={selected}>
            {rest}
          </AddToCart>
        ) : (
          rest
        )}
      </div>
    </div>
  );
}
