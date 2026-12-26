import type { Metadata } from "next";
import Link from "next/link";
import adminStyles from "../admin.module.css";
import styles from "./returns.module.css";
import {
  formatVietnamDateTime,
  requireAdminOrRedirect,
} from "@/lib/admin";
import {
  listAdminReturns,
  returnListHref,
} from "@/lib/admin-returns";
import { ROLE_LABELS } from "@/lib/auth";
import {
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  RETURN_STATUS_VALUES,
} from "@/lib/returns";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";
import { returnStatusBadgeClass } from "./status-badge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đổi trả — Quản trị",
  robots: { index: false, follow: false },
};

type ReturnsPageProps = {
  searchParams: Promise<{
    "trang-thai"?: string | string[];
    trang?: string | string[];
  }>;
};

export default async function AdminReturnsPage({
  searchParams,
}: ReturnsPageProps) {
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ dựa vào layout.
  const access = await requireAdminOrRedirect(supabase, "/admin/doi-tra");

  const params = await searchParams;
  const rawStatus =
    typeof params["trang-thai"] === "string" ? params["trang-thai"] : "all";
  const rawPage = typeof params.trang === "string" ? params.trang : "1";

  const result = await listAdminReturns(
    supabase,
    createServiceSupabaseClient,
    { status: rawStatus, page: rawPage },
  );

  return (
    <div className={styles.page}>
      <header className={adminStyles.pageHeader}>
        <p className={adminStyles.eyebrow}>Khu vực quản trị</p>
        <div className={adminStyles.pageTitleRow}>
          <h1 className={adminStyles.pageTitle}>Yêu cầu đổi trả</h1>
          <span className={adminStyles.roleBadge}>
            {ROLE_LABELS[access.role]}
          </span>
        </div>
        <p className={adminStyles.pageDesc}>
          Lọc theo trạng thái, bấm mã đơn hoặc “Xem chi tiết” để duyệt, nhận
          lại hàng và ghi nhận hoàn tiền.
        </p>
      </header>

      <form
        method="GET"
        action="/admin/doi-tra"
        className={styles.filterForm}
      >
        <div className={styles.field}>
          <label htmlFor="return-filter-status" className={styles.label}>
            Trạng thái yêu cầu
          </label>
          <select
            id="return-filter-status"
            name="trang-thai"
            defaultValue={result.query.status}
            className={styles.select}
          >
            <option value="all">Tất cả</option>
            {RETURN_STATUS_VALUES.map((status) => (
              <option key={status} value={status}>
                {RETURN_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterActions}>
          <button type="submit" className={styles.secondaryButton}>
            Lọc
          </button>
          {result.query.status !== "all" ? (
            <Link href="/admin/doi-tra" className={styles.textLink}>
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
          <p className={adminStyles.stateTitle}>
            Chưa tải được danh sách yêu cầu đổi trả
          </p>
          <p className={adminStyles.stateText}>{result.error}</p>
        </div>
      ) : result.items.length === 0 ? (
        <div className={adminStyles.stateCard}>
          <p className={adminStyles.stateTitle}>
            {result.query.status !== "all"
              ? "Không có yêu cầu nào ở trạng thái này"
              : "Chưa có yêu cầu đổi trả nào"}
          </p>
          <p className={adminStyles.stateText}>
            {result.query.status !== "all"
              ? "Thử bỏ lọc trạng thái để xem tất cả yêu cầu."
              : "Yêu cầu khách gửi từ trang đơn hàng sẽ hiện tại đây."}
          </p>
        </div>
      ) : (
        <>
          <p className={adminStyles.countText} role="status">
            Tổng {result.total} yêu cầu · Trang {result.page} /{" "}
            {result.totalPages}
          </p>

          <ul
            className={adminStyles.cardList}
            aria-label="Danh sách yêu cầu đổi trả"
          >
            {result.items.map((item) => (
              <li key={item.id}>
                <article className={adminStyles.orderCard}>
                  <div className={adminStyles.orderCardHeader}>
                    <Link
                      href={`/admin/doi-tra/${item.id}`}
                      className={`${adminStyles.orderCode} ${styles.orderCodeLink}`}
                    >
                      Đơn {item.orderCode}
                    </Link>
                    <span className={returnStatusBadgeClass(item.status)}>
                      {RETURN_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <dl className={adminStyles.orderMeta}>
                    <div className={adminStyles.metaRow}>
                      <dt>Người gửi</dt>
                      <dd>
                        {item.recipientName ?? "Chưa có tên"}
                        {item.recipientPhone
                          ? ` · ${item.recipientPhone}`
                          : ""}
                      </dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Lý do</dt>
                      <dd>
                        {item.reason === "doi_y" ? (
                          <span
                            className={`${styles.markerBadge} ${styles.markerDanger}`}
                          >
                            Đổi ý
                          </span>
                        ) : (
                          RETURN_REASON_LABELS[item.reason]
                        )}
                      </dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Món trả</dt>
                      <dd>
                        {item.itemCount} món · {item.totalQuantity} cái
                      </dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Gửi lúc</dt>
                      <dd>{formatVietnamDateTime(item.createdAt)}</dd>
                    </div>
                  </dl>
                  <Link
                    href={`/admin/doi-tra/${item.id}`}
                    className={styles.textLink}
                  >
                    Xem chi tiết →
                  </Link>
                </article>
              </li>
            ))}
          </ul>

          <div className={adminStyles.tableWrap}>
            <table className={adminStyles.table}>
              <thead>
                <tr>
                  <th scope="col">Mã đơn</th>
                  <th scope="col">Người gửi</th>
                  <th scope="col">Lý do</th>
                  <th scope="col">Món trả</th>
                  <th scope="col">Gửi lúc</th>
                  <th scope="col">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link
                        href={`/admin/doi-tra/${item.id}`}
                        className={`${adminStyles.orderCode} ${styles.orderCodeLink}`}
                      >
                        {item.orderCode}
                      </Link>
                    </td>
                    <td>
                      <strong>{item.recipientName ?? "Chưa có tên"}</strong>
                      {item.recipientPhone ? (
                        <div className={styles.subText}>
                          {item.recipientPhone}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {item.reason === "doi_y" ? (
                        <span
                          className={`${styles.markerBadge} ${styles.markerDanger}`}
                        >
                          Đổi ý
                        </span>
                      ) : (
                        RETURN_REASON_LABELS[item.reason]
                      )}
                    </td>
                    <td>
                      {item.itemCount} món · {item.totalQuantity} cái
                    </td>
                    <td>{formatVietnamDateTime(item.createdAt)}</td>
                    <td>
                      <span className={returnStatusBadgeClass(item.status)}>
                        {RETURN_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.totalPages > 1 ? (
            <nav
              className={styles.pagination}
              aria-label="Phân trang yêu cầu đổi trả"
            >
              {result.page > 1 ? (
                <Link
                  href={returnListHref(result.query, {
                    page: result.page - 1,
                  })}
                  className={styles.secondaryButton}
                  rel="prev"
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
                  href={returnListHref(result.query, {
                    page: result.page + 1,
                  })}
                  className={styles.secondaryButton}
                  rel="next"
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
