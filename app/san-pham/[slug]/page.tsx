import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductInfo } from "./product-info";
import { ProductView } from "./product-view";
import styles from "./product.module.css";
import { ProductCard } from "@/components/product-card";
import {
  loadProduct,
  loadRelatedProducts,
  productJsonLd,
  type ProductDetail,
} from "@/lib/products";
import { loadComparisons } from "@/lib/recordings";

type ProductPageProps = PageProps<"/san-pham/[slug]">;

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const product = await loadProduct((await params).slug);
  if (!product) return { title: "Không tìm thấy trang" };

  const description =
    product.description?.slice(0, 160) ??
    `${product.name} tại Bittersweet, tiệm nhạc cụ.`;

  return {
    title: product.name,
    description,
    openGraph: {
      title: product.name,
      description,
      images: product.images.slice(0, 1).map(({ url, alt }) => ({ url, alt })),
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const product = await loadProduct((await params).slug);
  if (!product) notFound();

  // Không đọc được phần so sánh thì trang sản phẩm vẫn phải mở được.
  const comparable =
    product.sounds.length > 0
      ? await loadComparisons().then(
          (groups) =>
            groups.flatMap((group) => group.recordings.map((item) => item.id)),
          (error: unknown) => {
            console.error(error);
            return [];
          },
        )
      : [];

  const jsonLd = productJsonLd(
    product,
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://127.0.0.1:3000",
  );

  return (
    <section className={`container ${styles.section}`}>
      {/* Không khai hàng mẫu với Google như hàng đang bán. */}
      {product.isSample ? null : (
        <script
          type="application/ld+json"
          // Đổi dấu < để mô tả sản phẩm không chèn được thẻ HTML.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <nav aria-label="Đường dẫn">
        <Link
          href={`/nhac-cu/${product.category.slug}`}
          className={styles.back}
        >
          ← {product.category.name}
        </Link>
      </nav>

      <ProductView product={product} comparable={comparable}>
        <ProductInfo product={product} />
      </ProductView>

      <Suspense fallback={null}>
        <Related product={product} />
      </Suspense>
    </section>
  );
}

async function Related({ product }: { product: ProductDetail }) {
  // Thiếu phần gợi ý thì trang sản phẩm vẫn dùng được.
  const related = await loadRelatedProducts(product).catch((error: unknown) => {
    console.error(error);
    return [];
  });
  if (related.length === 0) return null;

  return (
    <section className={styles.related} aria-labelledby="cung-loai">
      <h2 id="cung-loai" className={styles.relatedTitle}>
        Cùng loại, gần giá
      </h2>
      <ul className={styles.relatedList}>
        {related.map((item) => (
          <li key={item.slug}>
            <ProductCard product={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
