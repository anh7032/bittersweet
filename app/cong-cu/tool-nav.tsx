"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TOOLS } from "./tools";
import styles from "./tool.module.css";

export function ToolNav() {
  const pathname = usePathname();
  if (pathname === "/cong-cu") return null;

  return (
    <nav aria-label="Công cụ" className={styles.nav}>
      <Link href="/cong-cu">Tất cả công cụ</Link>
      {TOOLS.map(({ slug, name }) => (
        <Link
          key={slug}
          href={`/cong-cu/${slug}`}
          aria-current={pathname === `/cong-cu/${slug}` ? "page" : undefined}
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
