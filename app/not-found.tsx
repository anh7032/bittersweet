import type { Metadata } from "next";
import Link from "next/link";
import styles from "./status-page.module.css";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
};

export default function NotFound() {
  return (
    <section className={styles.section} aria-labelledby="tieu-de-404">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Lỗi 404</p>
          <h1 id="tieu-de-404" className={styles.title}>
            Không tìm thấy trang này
          </h1>
          <p className={styles.description}>
            Đường dẫn bạn mở có thể đã đổi hoặc không còn tồn tại. Quay về trang chủ để tiếp tục tìm nhạc cụ nhé.
          </p>
          <div className={styles.actions}>
            <Link href="/" className={styles.primaryAction}>
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
