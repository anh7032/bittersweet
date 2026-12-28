import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import styles from "../catalog.module.css";
import { PageBand } from "@/components/page-band";
import { ProductCard } from "@/components/product-card";
import { findFamily } from "@/lib/families";
import {
  loadCategory,
  loadCategoryProducts,
  parsePage,
  type Category,
} from "@/lib/products";

type CategoryPageProps = PageProps<"/nhac-cu/[danh-muc]">;

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const category = await loadCategory((await params)["danh-muc"]);
  if (!category) return { title: "Không tìm thấy trang" };

  return {
    title: category.name,
    description: `${category.name} tại Bittersweet, tiệm nhạc cụ.`,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  // Tìm danh mục trước Suspense để đường dẫn sai trả đúng mã 404.
  const category = await loadCategory((await params)["danh-muc"]);
  if (!category) notFound();

  const page = parsePage((await searchParams).trang);

  const family = findFamily(category.slug);

  return (
    <>
      <PageBand
        title={category.name}
        lead={family?.blurb}
        back={{ href: "/nhac-cu", label: "Tất cả nhạc cụ" }}
        family={family}
      />
      <section className={`container ${styles.section}`}>
        <Suspense key={page} fallback={<ProductsLoading />}>
          <Products category={category} page={page} />
        </Suspense>
      </section>
    </>
  );
}

async function Products({
  category,
  page,
}: {
  category: Category;
  page: number;
}) {
  const result = await loadCategoryProducts(category.id, page);
  const pageHref = (target: number) =>
    target > 1
      ? `/nhac-cu/${category.slug}?trang=${target}`
      : `/nhac-cu/${category.slug}`;

  if (result.total === 0) {
    return (
      <div className={styles.empty}>
        <h2 className={styles.emptyTitle}>Danh mục này chưa có sản phẩm</h2>
        <p className={styles.muted}>
          Tiệm đang bổ sung hàng. Bạn xem các nhạc cụ khác trước nhé.
        </p>
        <Link href="/nhac-cu" className={styles.primaryAction}>
          Xem tất cả nhạc cụ
        </Link>
      </div>
    );
  }

  return (
    <>
      <h2 className={styles.count}>{result.total} sản phẩm</h2>
      <ul className={styles.productGrid}>
        {result.items.map((product, index) => (
          <li key={product.slug}>
            <ProductCard product={product} priority={index < 4} />
          </li>
        ))}
      </ul>
      {result.totalPages > 1 ? (
        <nav aria-label="Phân trang" className={styles.pagination}>
          {result.page > 1 ? (
            <Link
              href={pageHref(result.page - 1)}
              rel="prev"
              className={styles.pageLink}
            >
              Trang trước
            </Link>
          ) : null}
          <span className={styles.pageStatus}>
            Trang {result.page} / {result.totalPages}
          </span>
          {result.page < result.totalPages ? (
            <Link
              href={pageHref(result.page + 1)}
              rel="next"
              className={styles.pageLink}
            >
              Trang sau
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

function ProductsLoading() {
  return (
    <div role="status">
      <p className={styles.count}>Đang tải sản phẩm…</p>
      <div className={styles.productGrid} aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className={styles.placeholder} />
        ))}
      </div>
    </div>
  );
}
