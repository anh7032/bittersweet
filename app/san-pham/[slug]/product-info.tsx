import styles from "./product.module.css";
import type { ProductDetail } from "@/lib/products";

/** Thông số tên này được tách thành danh sách riêng, mỗi món cách nhau bằng dấu phẩy. */
const IN_THE_BOX = "Trong hộp";

/** Mô tả và thông số chung, không đổi theo biến thể. */
export function ProductInfo({ product }: { product: ProductDetail }) {
  const specs = product.specs.filter(([name]) => name !== IN_THE_BOX);
  const box = product.specs
    .filter(([name]) => name === IN_THE_BOX)
    .flatMap(([, value]) => value.split(","))
    .map((item) => item.trim())
    .filter(Boolean);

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
      {box.length > 0 ? (
        <section className={styles.block} aria-labelledby="trong-hop">
          <h2 id="trong-hop" className={styles.heading}>
            Trong hộp có
          </h2>
          <ul className={styles.box}>
            {box.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {specs.length > 0 ? (
        <section className={styles.block} aria-labelledby="thong-so">
          <h2 id="thong-so" className={styles.heading}>
            Thông số
          </h2>
          <dl className={styles.specs}>
            {specs.map(([name, value]) => (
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
