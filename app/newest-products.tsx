import styles from "./page.module.css";
import { ProductCard } from "@/components/product-card";
import type { ProductCardData } from "@/lib/products";

export function NewestProducts({
  products,
}: {
  products: ProductCardData[] | null;
}) {
  if (!products) {
    return (
      <p role="alert" className={styles.note}>
        Chưa tải được hàng mới. Bạn tải lại trang, hoặc chọn một danh mục ở
        trên.
      </p>
    );
  }
  if (products.length === 0) {
    return (
      <p className={styles.note}>
        Tiệm đang chụp ảnh và lên hàng. Những món đầu tiên sẽ hiện ở đây.
      </p>
    );
  }
  return (
    <ul className={styles.products}>
      {products.map((product) => (
        <li key={product.slug}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
