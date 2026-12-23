"use client";

import Link from "next/link";
import styles from "./status-page.module.css";

type ErrorPageProps = {
  error: unknown;
  retry: () => void;
};

export default function ErrorPage({ retry }: ErrorPageProps) {
  return (
    <section className={styles.section} aria-labelledby="tieu-de-loi" role="alert">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Có sự cố</p>
          <h1 id="tieu-de-loi" className={styles.title}>
            Chưa tải được trang này
          </h1>
          <p className={styles.description}>
            Trang đang gặp trục trặc tạm thời. Bạn thử bấm tải lại hoặc quay về trang chủ nhé.
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.primaryAction}
              onClick={() => retry()}
            >
              Thử lại
            </button>
            <Link href="/" className={styles.secondaryLink}>
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
