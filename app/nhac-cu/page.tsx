import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import styles from "./catalog.module.css";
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
    <section className={`container ${styles.section}`}>
      <h1 className={styles.title}>Nhạc cụ</h1>
      <ul className={styles.categoryGrid}>
        {categories.map((category) => (
          <li key={category.slug}>
            <Link href={`/nhac-cu/${category.slug}`} className={styles.category}>
              <span className={styles.categoryFrame}>
                {category.image ? (
                  <Image
                    src={category.image.url}
                    alt=""
                    width={600}
                    height={450}
                    unoptimized
                    className={styles.categoryImage}
                  />
                ) : (
                  <span className={styles.muted}>Chưa có ảnh</span>
                )}
              </span>
              <span className={styles.categoryName}>{category.name}</span>
              <span className={styles.muted}>
                {category.productCount > 0
                  ? `${category.productCount} sản phẩm`
                  : "Chưa có sản phẩm"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
