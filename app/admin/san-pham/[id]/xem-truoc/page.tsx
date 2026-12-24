import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import adminStyles from "../../../admin.module.css";
import styles from "../../products.module.css";
import { requireAdminOrRedirect } from "@/lib/admin";
import { formatVnd } from "@/lib/money";
import {
  getAdminProductDetail,
  PRODUCT_STATUS_LABELS,
} from "@/lib/admin-products";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Xem trước sản phẩm — Quản trị",
  robots: { index: false, follow: false },
};

type PreviewProductPageProps = {
  params: Promise<{ id: string }>;
};

export default async function PreviewProductPage({
  params,
}: PreviewProductPageProps) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ ở layout.
  await requireAdminOrRedirect(supabase, `/admin/san-pham/${id}/xem-truoc`);

  const detail = await getAdminProductDetail(
    supabase,
    createServiceSupabaseClient,
    id,
  );

  if (!detail.ok) {
    if (detail.notFound) {
      notFound();
    }
    return (
      <div
        className={`${adminStyles.stateCard} ${adminStyles.stateCardError}`}
        role="alert"
      >
        <p className={adminStyles.stateTitle}>Chưa tải được bản xem trước</p>
        <p className={adminStyles.stateText}>{detail.error}</p>
      </div>
    );
  }

  const { product } = detail;
  const visibleVariants = product.variants.filter((v) => v.isActive);

  return (
    <div className={styles.stack}>
      <header className={adminStyles.pageHeader}>
        <div className={styles.headerActions}>
          <Link
            href={`/admin/san-pham/${product.id}`}
            className={styles.textLink}
          >
            ← Quay lại chỉnh sửa
          </Link>
        </div>
        <div className={adminStyles.pageTitleRow}>
          <h1 className={adminStyles.pageTitle}>Xem trước sản phẩm</h1>
          <span
            className={`${adminStyles.statusBadge} ${
              product.status === "published"
                ? styles.badgePublished
                : product.status === "archived"
                  ? styles.badgeArchived
                  : styles.badgeDraft
            }`}
          >
            {PRODUCT_STATUS_LABELS[product.status]}
          </span>
        </div>
      </header>

      <aside className={styles.previewBanner} role="note">
        <strong>Bản xem trước quản trị:</strong>{" "}
        {product.status === "published"
          ? "Sản phẩm đang ở trạng thái Đang bán."
          : "Khách hàng chưa thấy sản phẩm này vì chưa ở trạng thái Đang bán."}
      </aside>

      <article className={styles.previewCard}>
        <div className={styles.previewImagePlaceholder}>
          Chưa có ảnh sản phẩm. Tải ảnh chụp thật sẽ được bổ sung ở T42.
        </div>

        <div>
          <p className={adminStyles.eyebrow}>
            {product.categoryName}
            {product.brandName ? ` · ${product.brandName}` : ""}
          </p>
          <h2 className={adminStyles.pageTitle}>{product.name}</h2>
        </div>

        <p className={`price ${styles.previewPrice}`}>
          {formatVnd(product.price)}
        </p>

        {product.description ? (
          <p className={styles.previewDescription}>{product.description}</p>
        ) : (
          <p className={styles.panelNote}>Chưa có mô tả.</p>
        )}

        <section aria-labelledby="tieu-de-bien-the-xem-truoc">
          <h3 id="tieu-de-bien-the-xem-truoc" className={styles.panelHeading}>
            Biến thể mở bán ({visibleVariants.length})
          </h3>
          {visibleVariants.length === 0 ? (
            <p className={styles.panelNote}>
              Chưa có biến thể nào đang mở bán.
            </p>
          ) : (
            <ul className={styles.previewVariants}>
              {visibleVariants.map((variant) => (
                <li key={variant.id} className={styles.previewVariantRow}>
                  <div>
                    <p className={styles.variantName}>{variant.name}</p>
                    <p className={styles.variantSku}>
                      {[variant.color, variant.size].filter(Boolean).join(" · ") ||
                        variant.sku}
                    </p>
                  </div>
                  <div className={styles.headerActions}>
                    <span className="price">
                      <strong>{formatVnd(variant.price)}</strong>
                    </span>
                    <span className={adminStyles.statusBadge}>
                      {variant.stock > 0 ? "Còn hàng" : "Hết hàng"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </article>
    </div>
  );
}
