import Image from "next/image";
import Link from "next/link";
import styles from "./product-card.module.css";
import { formatVnd } from "@/lib/money";
import type { ProductCardData } from "@/lib/products";

type ProductCardProps = {
  product: ProductCardData;
  /** Ảnh thấy ngay khi mở trang thì tải trước, còn lại tải khi cuộn tới. */
  priority?: boolean;
};

export function ProductCard({ product, priority = false }: ProductCardProps) {
  return (
    <article className={styles.card}>
      <div className={styles.frame}>
        {product.image ? (
          <Image
            src={product.image.url}
            alt={product.image.alt}
            width={600}
            height={600}
            unoptimized
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            className={styles.image}
          />
        ) : (
          <span className={styles.noImage}>Chưa có ảnh</span>
        )}
        {product.isSample ? (
          <span className={styles.sample}>Hàng mẫu</span>
        ) : null}
        {product.soldOut ? (
          <span className={styles.soldOut}>Hết hàng</span>
        ) : null}
      </div>

      {product.brand ? <p className={styles.brand}>{product.brand}</p> : null}
      <h3 className={styles.name}>
        {/* Không tải trước: một trang có 24 thẻ, mỗi thẻ là một lần đọc database. */}
        <Link
          href={`/san-pham/${product.slug}`}
          prefetch={false}
          className={styles.link}
        >
          {product.name}
        </Link>
      </h3>
      <p className={styles.price}>
        {product.priceVaries ? "Từ " : null}
        <span className="price">{formatVnd(product.price)}</span>
      </p>
    </article>
  );
}
