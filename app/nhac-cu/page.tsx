import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import styles from "./catalog.module.css";
import { PageBand } from "@/components/page-band";
import { cutoutSrc, findFamily } from "@/lib/families";
import { loadCategories } from "@/lib/products";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nhạc cụ",
  description:
    "Guitar, phím, trống, violin, kèn sáo, nhạc cụ dân tộc và phụ kiện tại Bittersweet.",
};

export default async function CategoriesPage() {
  const categories = await loadCategories();

  return (
    <>
      <PageBand
        title="Nhạc cụ"
        family={findFamily("violin-day-keo")}
        lead="Bảy gian, từ đại dương cầm tới miếng gảy. Chưa biết chọn gì thì trả lời 5 câu ở mục Chọn món đầu tiên."
      />
      <section className={`container ${styles.section}`} aria-label="Các nhóm nhạc cụ">
        <ul className={styles.categoryGrid}>
          {categories.map((category) => {
            const family = findFamily(category.slug);
            return (
              <li key={category.slug}>
                <Link href={`/nhac-cu/${category.slug}`} className={styles.category}>
                  <span className={styles.categoryFrame}>
                    {family ? (
                      <Image
                        src={cutoutSrc(family.slug)}
                        alt=""
                        width={family.width}
                        height={family.height}
                        unoptimized
                        className={styles.categoryImage}
                        data-tall={family.height > family.width * 1.5 || undefined}
                      />
                    ) : null}
                  </span>
                  <h2 className={styles.categoryName}>{category.name}</h2>
                  <span className={styles.muted}>
                    {category.productCount > 0
                      ? `${category.productCount} sản phẩm`
                      : "Chưa có sản phẩm"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
