"use client";

import Link from "next/link";
import styles from "../status-page.module.css";

type SearchErrorProps = {
  error: unknown;
  retry: () => void;
};

export default function SearchError({ retry }: SearchErrorProps) {
  return (
    <section
      className={styles.section}
      aria-labelledby="tieu-de-loi-tim-kiem"
      role="alert"
    >
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Có sự cố</p>
          <h1 id="tieu-de-loi-tim-kiem" className={styles.title}>
            Không tải được kết quả tìm kiếm
          </h1>
          <p className={styles.description}>
            Có lỗi khi tìm sản phẩm. Bạn thử lại, hoặc xóa bộ lọc để xem lại từ
            đầu nhé.
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.primaryAction}
              onClick={() => retry()}
            >
              Thử lại
            </button>
            <Link href="/tim-kiem" className={styles.secondaryLink}>
              Xóa bộ lọc
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
