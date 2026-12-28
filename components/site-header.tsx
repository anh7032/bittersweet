import Image from "next/image";
import Link from "next/link";
import { CartCount } from "./cart-count";
import { MobileMenu, type NavLink } from "./mobile-menu";
import styles from "./site-header.module.css";

const NAV_LINKS: readonly NavLink[] = [
  { href: "/nhac-cu", label: "Nhạc cụ" },
  { href: "/nhac-cu-dau-tien", label: "Chọn món đầu tiên" },
  { href: "/cong-cu", label: "Công cụ" },
  { href: "/tim-kiem", label: "Tìm kiếm" },
  { href: "/tra-cuu", label: "Tra cứu đơn" },
  { href: "/gio-hang", label: "Giỏ hàng" },
];

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={`container ${styles.inner}`}>
        <Link href="/" className={styles.brand} aria-label="Bittersweet — trang chủ">
          <Image
            src="/brand/logo-dark.svg"
            alt="Bittersweet"
            width={160}
            height={35}
            priority
            className={styles.logo}
          />
        </Link>

        <nav aria-label="Điều hướng chính" className={styles.desktopNav}>
          <ul className={styles.desktopList}>
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                {/* shortcut: tắt prefetch khi các trang chưa được tạo (T14–T26), bật lại khi trang có thật */}
                <Link href={link.href} prefetch={false} className={styles.desktopLink}>
                  {link.label}
                  {link.href === "/gio-hang" ? <CartCount /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <MobileMenu links={NAV_LINKS} />
      </div>
    </header>
  );
}
