"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./admin.module.css";

const ADMIN_NAV = [
  { href: "/admin", label: "Đơn cần xử lý", exact: true },
  { href: "/admin/don-hang", label: "Đơn hàng", exact: false },
  { href: "/admin/doi-tra", label: "Đổi trả", exact: false },
  { href: "/admin/phieu-kiem", label: "Phiếu kiểm", exact: false },
  { href: "/admin/san-pham", label: "Sản phẩm", exact: false },
  { href: "/admin/kho", label: "Kho", exact: false },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Menu quản trị">
      <ul className={styles.navList}>
        {ADMIN_NAV.map((item) => {
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={
                  isActive
                    ? `${styles.navLink} ${styles.navLinkActive}`
                    : styles.navLink
                }
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
