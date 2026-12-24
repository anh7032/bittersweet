import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./info-page.module.css";

const INFO_NAV = [
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/lien-he", label: "Liên hệ" },
  { href: "/giao-hang", label: "Giao hàng" },
  { href: "/doi-tra", label: "Đổi trả" },
  { href: "/bao-hanh", label: "Bảo hành" },
  { href: "/bao-mat", label: "Bảo mật dữ liệu" },
] as const;

export default function InfoLayout({ children }: { children: ReactNode }) {
  return (
    <section className={styles.section}>
      <div className="container">
        <Link href="/" className={styles.backLink}>
          ← Về trang chủ
        </Link>

        <aside className={styles.notice} role="note" aria-label="Lưu ý bản chạy thử">
          <strong>Trang đang chạy thử:</strong> Bittersweet hiện chưa bán hàng thật và
          chưa nhận đơn hay thanh toán thực tế. Các mục ghi{" "}
          <strong>“Đang cập nhật”</strong> sẽ được chủ tiệm bổ sung và xác nhận trước khi
          mở bán.
        </aside>

        <article className={styles.article}>{children}</article>

        <nav aria-label="Các trang thông tin khác" className={styles.nav}>
          <h2 className={styles.navHeading}>Thông tin tiệm và chính sách</h2>
          <ul className={styles.navList}>
            {INFO_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={styles.navLink}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}
