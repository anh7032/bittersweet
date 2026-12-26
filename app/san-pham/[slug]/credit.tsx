import styles from "./product.module.css";
import type { ProductDetailMedia } from "@/lib/products";

type CreditProps = {
  label: string;
  media: ProductDetailMedia;
};

export function Credit({ label, media }: CreditProps) {
  return (
    <p className={styles.credit}>
      {label}:{" "}
      {/* Ảnh, bản thu của tiệm không có link nguồn. */}
      {/^https?:\/\//i.test(media.sourceUrl) ? (
        <a href={media.sourceUrl} target="_blank" rel="noopener noreferrer">
          {media.author}
        </a>
      ) : (
        media.author
      )}
      , {media.license}
    </p>
  );
}
