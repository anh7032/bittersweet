import type { Metadata } from "next";
import { CartView } from "./cart-view";
import styles from "./cart.module.css";

export const metadata: Metadata = {
  title: "Giỏ hàng",
  robots: { index: false },
};

export default function CartPage() {
  return (
    <section className={`container ${styles.section}`}>
      <h1 className={styles.title}>Giỏ hàng</h1>
      <CartView />
    </section>
  );
}
