import type { Metadata } from "next";
import Link from "next/link";
import { TOOLS } from "./tools";
import styles from "./tool.module.css";

export const metadata: Metadata = {
  title: "Công cụ cho người chơi nhạc",
  description:
    "Công cụ miễn phí chạy ngay trên web cho người chơi nhạc, không cần cài app hay tạo tài khoản.",
  alternates: { canonical: "/cong-cu" },
};

export default function ToolsPage() {
  return (
    <>
      <h1 className={styles.title}>Công cụ cho người chơi nhạc</h1>
      <p className={styles.lead}>
        Miễn phí, mở là dùng, không cần cài app hay tạo tài khoản.
      </p>
      <ul className={styles.list}>
        {TOOLS.map(({ slug, name, blurb }) => (
          <li key={slug}>
            <Link href={`/cong-cu/${slug}`} className={styles.listLink}>
              <h2 className={styles.listName}>{name}</h2>
              <span>{blurb}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
