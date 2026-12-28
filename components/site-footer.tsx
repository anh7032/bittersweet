import Image from "next/image";
import Link from "next/link";
import styles from "./site-footer.module.css";

const CATEGORY_LINKS = [
  { href: "/nhac-cu/guitar-ukulele", label: "Guitar & Ukulele" },
  { href: "/nhac-cu/phim", label: "Phím" },
  { href: "/nhac-cu/trong-go", label: "Trống & Gõ" },
  { href: "/nhac-cu/violin-day-keo", label: "Violin & Dây kéo" },
  { href: "/nhac-cu/ken-sao", label: "Kèn & Sáo" },
  { href: "/nhac-cu/nhac-cu-dan-toc", label: "Nhạc cụ dân tộc" },
  { href: "/nhac-cu/phu-kien", label: "Phụ kiện" },
  { href: "/nhac-cu-dau-tien", label: "Chọn nhạc cụ đầu tiên" },
] as const;

const ORDER_LINKS = [
  { href: "/gio-hang", label: "Giỏ hàng" },
  { href: "/tra-cuu", label: "Tra cứu đơn" },
  { href: "/tai-khoan", label: "Tài khoản" },
] as const;

const INFO_LINKS = [
  { href: "/cong-cu", label: "Công cụ cho người chơi" },
  { href: "/gioi-thieu", label: "Giới thiệu" },
  { href: "/lien-he", label: "Liên hệ" },
  { href: "/giao-hang", label: "Giao hàng" },
  { href: "/doi-tra", label: "Đổi trả" },
  { href: "/bao-hanh", label: "Bảo hành" },
  { href: "/bao-mat", label: "Bảo mật dữ liệu" },
] as const;

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.brandBlock}>
          <Link href="/" className={styles.logoLink} aria-label="Bittersweet — trang chủ">
            <Image
              src="/brand/logo-dark.svg"
              alt="Bittersweet"
              width={160}
              height={35}
              className={styles.logo}
            />
          </Link>
          <p className={styles.tagline}>Buồn vui gì cũng thành nhạc.</p>
          <p className={styles.note}>Bittersweet, tiệm nhạc cụ.</p>
        </div>

        <nav aria-label="Danh mục nhạc cụ" className={styles.column}>
          <h2 className={styles.heading}>Nhạc cụ</h2>
          <ul className={styles.list}>
            {CATEGORY_LINKS.map((link) => (
              <li key={link.href}>
                {/* Không tải trước: 7 trang danh mục đọc database mỗi lần mở. */}
                <Link href={link.href} prefetch={false} className={styles.link}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Đơn hàng" className={styles.column}>
          <h2 className={styles.heading}>Đơn hàng</h2>
          <ul className={styles.list}>
            {ORDER_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} prefetch={false} className={styles.link}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Thông tin tiệm" className={styles.column}>
          <h2 className={styles.heading}>Hỗ trợ</h2>
          <ul className={styles.list}>
            {INFO_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={styles.link}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className={`container ${styles.bottom}`}>
        <p>© 2026 Bittersweet</p>
      </div>
    </footer>
  );
}
