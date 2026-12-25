import type { Metadata } from "next";
import Link from "next/link";
import adminStyles from "../../admin.module.css";
import { ProductForm } from "../_components/product-form";
import { createProductAction } from "../actions";
import styles from "../products.module.css";
import { requireAdminOrRedirect } from "@/lib/admin";
import { getAdminProductFormOptions } from "@/lib/admin-products";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Thêm sản phẩm — Quản trị",
  robots: { index: false, follow: false },
};

export default async function NewProductPage() {
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ ở layout.
  await requireAdminOrRedirect(supabase, "/admin/san-pham/moi");

  const options = await getAdminProductFormOptions(
    supabase,
    createServiceSupabaseClient,
  );

  return (
    <div className={styles.stack}>
      <header className={adminStyles.pageHeader}>
        <Link href="/admin/san-pham" className={styles.textLink}>
          ← Quay lại danh sách
        </Link>
        <h1 className={adminStyles.pageTitle}>Thêm sản phẩm</h1>
        <p className={adminStyles.pageDesc}>
          Tạo sản phẩm dưới dạng bản nháp hoặc đăng bán ngay. Sau khi lưu bạn có
          thể thêm các biến thể và xem trước.
        </p>
      </header>

      {!options.ok ? (
        <div
          className={`${adminStyles.stateCard} ${adminStyles.stateCardError}`}
          role="alert"
        >
          <p className={adminStyles.stateTitle}>Chưa tải được dữ liệu biểu mẫu</p>
          <p className={adminStyles.stateText}>{options.error}</p>
        </div>
      ) : options.categories.length === 0 ? (
        <div className={adminStyles.stateCard}>
          <p className={adminStyles.stateTitle}>Chưa có danh mục nào</p>
          <p className={adminStyles.stateText}>
            Cần có ít nhất một danh mục trong database trước khi tạo sản phẩm.
          </p>
        </div>
      ) : (
        <ProductForm
          mode="create"
          initialValues={{
            name: "",
            slug: "",
            categoryId: options.categories[0]?.id ?? "",
            brandId: "",
            description: "",
            price: "",
            shipSize: "",
            status: "draft",
          }}
          categories={options.categories}
          brands={options.brands}
          action={createProductAction}
        />
      )}
    </div>
  );
}
