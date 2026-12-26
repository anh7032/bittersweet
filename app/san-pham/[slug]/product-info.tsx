import styles from "./product.module.css";
import type { ProductDetail } from "@/lib/products";

/** Mô tả và thông số chung, không đổi theo biến thể. */
export function ProductInfo({ product }: { product: ProductDetail }) {
  return (
    <>
      {product.description ? (
        <section className={styles.block} aria-labelledby="mo-ta">
          <h2 id="mo-ta" className={styles.heading}>
            Mô tả
          </h2>
          <p className={styles.description}>{product.description}</p>
        </section>
      ) : null}
      {product.specs.length > 0 ? (
        <section className={styles.block} aria-labelledby="thong-so">
          <h2 id="thong-so" className={styles.heading}>
            Thông số
          </h2>
          <dl className={styles.specs}>
            {product.specs.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </>
  );
}
