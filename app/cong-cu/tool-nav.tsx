"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { TOOLS } from "./tools";
import styles from "./tool.module.css";

export function ToolNav() {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);

  // Màn hẹp phải vuốt ngang mới thấy hết, nên đưa mục đang mở vào giữa.
  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !current) return;
    nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [pathname]);

  if (pathname === "/cong-cu") return null;

  return (
    <nav ref={navRef} aria-label="Công cụ" className={styles.nav}>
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
