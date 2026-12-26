import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductInfo } from "../product-info";
import { ProductView } from "../product-view";
import styles from "../product.module.css";
import { loadProduct } from "@/lib/products";

type UnitPageProps = PageProps<"/san-pham/[slug]/[seri]">;

/** Sản phẩm thu lại còn đúng một món, để dùng chung khung trang sản phẩm. */
async function loadUnitProduct(params: UnitPageProps["params"]) {
  const { slug, seri } = await params;
  const product = await loadProduct(slug);
  const variant = product?.variants.find(
    ({ unit }) => unit?.serial === seri.toUpperCase(),
  );
  if (!product || !variant?.unit) return null;

  return {
    ...product,
    name: `${product.name}, seri ${variant.unit.serial}`,
    variants: [variant],
  };
}

export async function generateMetadata({
  params,
}: UnitPageProps): Promise<Metadata> {
  const product = await loadUnitProduct(params);
  if (!product) return { title: "Không tìm thấy trang" };

  const description = product.variants[0].unit?.condition.slice(0, 160);
  const image =
    product.images.find((item) => item.variantId === product.variants[0].id) ??
    product.images.find((item) => item.variantId === null);

  return {
    title: product.name,
    description,
    openGraph: {
      title: product.name,
      description,
      images: image ? [{ url: image.url, alt: image.alt }] : [],
    },
  };
}

export default async function UnitPage({ params }: UnitPageProps) {
  const product = await loadUnitProduct(params);
  if (!product) notFound();

  return (
    <section className={`container ${styles.section}`}>
      <nav aria-label="Đường dẫn">
        <Link href={`/san-pham/${product.slug}`} className={styles.back}>
          ← Xem các phiên bản khác
        </Link>
      </nav>
      <ProductView product={product}>
        <ProductInfo product={product} />
      </ProductView>
    </section>
  );
}
