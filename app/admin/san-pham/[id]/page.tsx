import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import adminStyles from "../../admin.module.css";
import { MediaManager } from "../_components/media-manager";
import { ProductForm } from "../_components/product-form";
import { ProductStatusControls } from "../_components/product-status-controls";
import { VariantsManager } from "../_components/variants-manager";
import { updateProductAction } from "../actions";
import styles from "../products.module.css";
import { requireAdminOrRedirect } from "@/lib/admin";
import {
  getAdminProductDetail,
  PRODUCT_STATUS_LABELS,
} from "@/lib/admin-products";
import { listAdminProductMedia } from "@/lib/media";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sửa sản phẩm — Quản trị",
  robots: { index: false, follow: false },
};

type EditProductPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ "da-luu"?: string | string[] }>;
};

export default async function EditProductPage({
  params,
  searchParams,
}: EditProductPageProps) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ ở layout.
  await requireAdminOrRedirect(supabase, `/admin/san-pham/${id}`);

  const [detail, mediaResult] = await Promise.all([
    getAdminProductDetail(supabase, createServiceSupabaseClient, id),
    listAdminProductMedia(supabase, createServiceSupabaseClient, id),
  ]);

  if (!detail.ok) {
    if (detail.notFound) {
      notFound();
    }
    return (
      <div
        className={`${adminStyles.stateCard} ${adminStyles.stateCardError}`}
        role="alert"
      >
        <p className={adminStyles.stateTitle}>Chưa tải được sản phẩm</p>
        <p className={adminStyles.stateText}>{detail.error}</p>
      </div>
    );
  }

  const query = await searchParams;
  const justCreated = query["da-luu"] === "1";
  const { product, categories, brands } = detail;
  const boundUpdate = updateProductAction.bind(null, product.id);

  return (
    <div className={styles.stack}>
      <header className={adminStyles.pageHeader}>
        <div className={styles.headerActions}>
          <Link href="/admin/san-pham" className={styles.textLink}>
            ← Danh sách sản phẩm
          </Link>
        </div>

        <div className={adminStyles.toolbar}>
          <div className={adminStyles.pageTitleRow}>
            <h1 className={adminStyles.pageTitle}>{product.name}</h1>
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

          <Link
            href={`/admin/san-pham/${product.id}/xem-truoc`}
            className={styles.secondaryButton}
          >
            Xem trước
          </Link>
        </div>
      </header>

      {justCreated ? (
        <p className={`${styles.alert} ${styles.alertSuccess}`} role="status">
          Đã tạo sản phẩm. Bạn có thể thêm biến thể và xem trước bên dưới.
        </p>
      ) : null}

      <ProductForm
        mode="edit"
        initialValues={{
          name: product.name,
          slug: product.slug,
          categoryId: product.categoryId,
          brandId: product.brandId ?? "",
          description: product.description ?? "",
          price: String(product.price),
          shipSize: product.shipSize,
          status: product.status,
        }}
        categories={categories}
        brands={brands}
        action={boundUpdate}
      />

      <MediaManager
        productId={product.id}
        initialItems={mediaResult.ok ? mediaResult.items : []}
        variants={product.variants}
        loadError={mediaResult.ok ? undefined : mediaResult.error}
      />

      <VariantsManager
        productId={product.id}
        defaultPrice={product.price}
        variants={product.variants}
      />

      <ProductStatusControls
        productId={product.id}
        status={product.status}
        hasOrders={product.hasOrders}
      />
    </div>
  );
}
