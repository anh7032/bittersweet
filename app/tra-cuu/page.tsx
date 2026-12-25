import type { Metadata } from "next";
import styles from "../dat-hang/checkout.module.css";
import { LookupForm } from "./lookup-form";
import { SHOP } from "@/lib/shop";

export const metadata: Metadata = {
  title: "Tra cứu đơn",
  description: "Xem trạng thái đơn hàng bằng mã đơn và số điện thoại.",
};

export default function LookupPage() {
  return (
    <section className={`container ${styles.section}`}>
      <h1 className={styles.title}>Tra cứu đơn</h1>
      <LookupForm />
      <p className={styles.muted}>
        Không nhớ mã đơn, bạn gọi <a href={SHOP.phoneHref}>{SHOP.phone}</a>.
      </p>
    </section>
  );
}
