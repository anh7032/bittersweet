import Image from "next/image";
import Link from "next/link";
import styles from "./page-band.module.css";
import { cutoutSrc, type Family } from "@/lib/families";

type PageBandProps = {
  title: string;
  lead?: string;
  back?: { href: string; label: string };
  family?: Family;
};

/** Khối mở đầu của trang hàng: tên lớn trên nền rượu, nhạc cụ tách nền đứng bên phải. */
export function PageBand({ title, lead, back, family }: PageBandProps) {
  return (
    <div className={styles.band}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.copy}>
          {back ? (
            <nav aria-label="Đường dẫn">
              <Link href={back.href} className={styles.back}>
                ← {back.label}
              </Link>
            </nav>
          ) : null}
          <h1 className={styles.title}>{title}</h1>
          {lead ? <p className={styles.lead}>{lead}</p> : null}
        </div>
        {family ? (
          <Image
            src={cutoutSrc(family.slug)}
            alt=""
            width={family.width}
            height={family.height}
            unoptimized
            loading="eager"
            fetchPriority="low"
            className={styles.image}
            data-tall={family.height > family.width * 1.5 || undefined}
          />
        ) : null}
      </div>
    </div>
  );
}
