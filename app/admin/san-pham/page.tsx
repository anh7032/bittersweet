import type { Metadata } from "next";
import Link from "next/link";
import adminStyles from "../admin.module.css";
import styles from "./products.module.css";
import { formatVietnamDateTime, requireAdminOrRedirect } from "@/lib/admin";
import { formatVnd } from "@/lib/money";
import {
  listAdminProducts,
  PRODUCT_STATUS_LABELS,
  type ProductStatus,
} from "@/lib/admin-products";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sản phẩm — Quản trị",
  robots: { index: false, follow: false },
};

function statusBadgeClass(status: ProductStatus): string {
  switch (status) {
    case "published":
      return `${adminStyles.statusBadge} ${styles.badgePublished}`;
    case "archived":
      return `${adminStyles.statusBadge} ${styles.badgeArchived}`;
    default:
      return `${adminStyles.statusBadge} ${styles.badgeDraft}`;
  }
}

function buildPageHref(q: string, status: string, page: number): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status && status !== "all") params.set("trang-thai", status);
  if (page > 1) params.set("trang", String(page));
  const qs = params.toString();
  return qs ? `/admin/san-pham?${qs}` : "/admin/san-pham";
}

type ProductsPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    "trang-thai"?: string | string[];
    trang?: string | string[];
    "da-xoa"?: string | string[];
  }>;
};

export default async function AdminProductsPage({
  searchParams,
}: ProductsPageProps) {
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ ở layout.
  await requireAdminOrRedirect(supabase, "/admin/san-pham");

  const params = await searchParams;
  const rawQ = typeof params.q === "string" ? params.q : "";
  const rawStatus =
    typeof params["trang-thai"] === "string" ? params["trang-thai"] : "all";
  const rawPage = typeof params.trang === "string" ? params.trang : "1";
  const deleted = params["da-xoa"] === "1";

  const result = await listAdminProducts(
    supabase,
    createServiceSupabaseClient,
    { q: rawQ, status: rawStatus, page: rawPage },
  );

  return (
    <div className={styles.stack}>
      <header className={adminStyles.pageHeader}>
        <p className={adminStyles.eyebrow}>Khu vực quản trị</p>
        <div className={adminStyles.toolbar}>
          <h1 className={adminStyles.pageTitle}>Sản phẩm</h1>
          <Link href="/admin/san-pham/moi" className={styles.primaryButton}>
            + Thêm sản phẩm
          </Link>
        </div>
        <p className={adminStyles.pageDesc}>
          Tìm kiếm và phân trang thực hiện ở server. Biến thể mới mặc định có
          tồn kho bằng 0; số tồn được quản lý riêng ở phần Kho (T44).
        </p>
      </header>

      {deleted ? (
        <p className={`${styles.alert} ${styles.alertSuccess}`} role="status">
          Đã xóa sản phẩm chưa có đơn hàng.
        </p>
      ) : null}

      <form
        method="GET"
        action="/admin/san-pham"
        className={styles.filterForm}
        role="search"
      >
        <div className={styles.field}>
          <label htmlFor="search-q" className={styles.label}>
            Tìm theo tên hoặc đường dẫn
          </label>
          <input
            id="search-q"
            name="q"
            type="search"
            defaultValue={result.query.q}
            placeholder="Ví dụ: đàn tranh, guitar…"
            className={styles.input}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="filter-status" className={styles.label}>
            Trạng thái
          </label>
          <select
            id="filter-status"
            name="trang-thai"
            defaultValue={result.query.status}
            className={styles.select}
          >
            <option value="all">Tất cả</option>
            <option value="draft">Bản nháp</option>
            <option value="published">Đang bán</option>
            <option value="archived">Đã ẩn</option>
          </select>
        </div>

        <div className={styles.filterActions}>
          <button type="submit" className={styles.secondaryButton}>
            Tìm lọc
          </button>
          {result.query.q || result.query.status !== "all" ? (
            <Link href="/admin/san-pham" className={styles.textLink}>
              Xóa lọc
            </Link>
          ) : null}
        </div>
      </form>

      {!result.ok ? (
        <div
          className={`${adminStyles.stateCard} ${adminStyles.stateCardError}`}
          role="alert"
        >
          <p className={adminStyles.stateTitle}>Chưa tải được sản phẩm</p>
          <p className={adminStyles.stateText}>{result.error}</p>
        </div>
      ) : result.items.length === 0 ? (
        <div className={adminStyles.stateCard}>
          <p className={adminStyles.stateTitle}>
            {result.query.q || result.query.status !== "all"
              ? "Không có sản phẩm khớp bộ lọc"
              : "Chưa có sản phẩm nào"}
          </p>
          <p className={adminStyles.stateText}>
            {result.query.q || result.query.status !== "all"
              ? "Thử đổi từ khóa tìm kiếm hoặc bỏ lọc trạng thái."
              : "Bấm “+ Thêm sản phẩm” để tạo sản phẩm đầu tiên."}
          </p>
        </div>
      ) : (
        <>
          <p className={adminStyles.countText} role="status">
            Tổng {result.total} sản phẩm · Trang {result.page} /{" "}
            {result.totalPages}
          </p>

          <ul className={adminStyles.cardList} aria-label="Danh sách sản phẩm">
            {result.items.map((item) => (
              <li key={item.id}>
                <article className={adminStyles.orderCard}>
                  <div className={adminStyles.orderCardHeader}>
                    <span className={adminStyles.orderCode}>{item.name}</span>
                    <span className={statusBadgeClass(item.status)}>
                      {PRODUCT_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <dl className={adminStyles.orderMeta}>
                    <div className={adminStyles.metaRow}>
                      <dt>Danh mục</dt>
                      <dd>{item.categoryName}</dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Giá</dt>
                      <dd className={`price ${adminStyles.orderTotal}`}>
                        {formatVnd(item.price)}
                      </dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Cập nhật</dt>
                      <dd>{formatVietnamDateTime(item.updatedAt)}</dd>
                    </div>
                  </dl>
                  <div className={styles.rowActions}>
                    <Link
                      href={`/admin/san-pham/${item.id}`}
                      className={styles.textLink}
                    >
                      Sửa
                    </Link>
                    <Link
                      href={`/admin/san-pham/${item.id}/xem-truoc`}
                      className={styles.textLink}
                    >
                      Xem trước
                    </Link>
                  </div>
                </article>
              </li>
            ))}
          </ul>

          <div className={adminStyles.tableWrap}>
            <table className={adminStyles.table}>
              <thead>
                <tr>
                  <th scope="col">Sản phẩm</th>
                  <th scope="col">Danh mục</th>
                  <th scope="col" className={adminStyles.alignRight}>
                    Giá
                  </th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Cập nhật</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td>{item.categoryName}</td>
                    <td className={`price ${adminStyles.alignRight}`}>
                      {formatVnd(item.price)}
                    </td>
                    <td>
                      <span className={statusBadgeClass(item.status)}>
                        {PRODUCT_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                    <td>{formatVietnamDateTime(item.updatedAt)}</td>
                    <td>
                      <div className={styles.rowActions}>
                        <Link
                          href={`/admin/san-pham/${item.id}`}
                          className={styles.textLink}
                        >
                          Sửa
                        </Link>
                        <Link
                          href={`/admin/san-pham/${item.id}/xem-truoc`}
                          className={styles.textLink}
                        >
                          Xem trước
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.totalPages > 1 ? (
            <nav className={styles.pagination} aria-label="Phân trang sản phẩm">
              {result.page > 1 ? (
                <Link
                  href={buildPageHref(
                    result.query.q,
                    result.query.status,
                    result.page - 1,
                  )}
                  className={styles.secondaryButton}
                >
                  ← Trang trước
                </Link>
              ) : (
                <span />
              )}

              <span className={styles.pageInfo}>
                Trang {result.page} / {result.totalPages}
              </span>

              {result.page < result.totalPages ? (
                <Link
                  href={buildPageHref(
                    result.query.q,
                    result.query.status,
                    result.page + 1,
                  )}
                  className={styles.secondaryButton}
                >
                  Trang sau →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
