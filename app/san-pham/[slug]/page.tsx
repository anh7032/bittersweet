import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductView } from "./product-view";
import styles from "./product.module.css";
import { loadProduct, productJsonLd } from "@/lib/products";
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
        {product.description ? (
          <section className={styles.block} aria-labelledby="mo-ta">
            <h2 id="mo-ta" className={styles.heading}>
              Mô tả
            </h2>
            <p className={styles.description}>{product.description}</p>
          </section>
        ) : null}
        {product.specs.length > 0 ? (
          <section className={styles.block} aria-labelledby="thong-so">
            <h2 id="thong-so" className={styles.heading}>
              Thông số
            </h2>
            <dl className={styles.specs}>
              {product.specs.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </ProductView>
    </section>
  );
}
