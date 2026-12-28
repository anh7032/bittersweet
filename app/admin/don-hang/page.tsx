import type { Metadata } from "next";
import Link from "next/link";
import adminStyles from "../admin.module.css";
import styles from "./orders.module.css";
import {
  formatVietnamDateTime,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  requireAdminOrRedirect,
} from "@/lib/admin";
import {
  listAdminOrders,
  orderListHref,
} from "@/lib/admin-orders";
import { ROLE_LABELS } from "@/lib/auth";
import { formatVnd } from "@/lib/money";
import { ORDER_STATUS_VALUES } from "@/lib/order-status";
import { DELIVERIES } from "@/lib/shipping";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";
import { orderStatusBadgeClass } from "./status-badge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đơn hàng — Quản trị",
  robots: { index: false, follow: false },
};

type OrdersPageProps = {
  searchParams: Promise<{
    q?: string | string[];
    "trang-thai"?: string | string[];
    trang?: string | string[];
  }>;
};

export default async function AdminOrdersPage({
  searchParams,
}: OrdersPageProps) {
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ dựa vào layout.
  const access = await requireAdminOrRedirect(supabase, "/admin/don-hang");

  const params = await searchParams;
  const rawQ = typeof params.q === "string" ? params.q : "";
  const rawStatus =
    typeof params["trang-thai"] === "string" ? params["trang-thai"] : "all";
  const rawPage = typeof params.trang === "string" ? params.trang : "1";

  const result = await listAdminOrders(
    supabase,
    createServiceSupabaseClient,
    { q: rawQ, status: rawStatus, page: rawPage },
  );

  return (
    <div className={styles.page}>
      <header className={adminStyles.pageHeader}>
        <p className={adminStyles.eyebrow}>Khu vực quản trị</p>
        <div className={adminStyles.pageTitleRow}>
          <h1 className={adminStyles.pageTitle}>Đơn hàng</h1>
          <span className={adminStyles.roleBadge}>
            {ROLE_LABELS[access.role]}
          </span>
        </div>
        <p className={adminStyles.pageDesc}>
          Lọc theo trạng thái, tìm mã đơn hoặc số điện thoại. Bấm mã đơn để xem
          chi tiết, đổi trạng thái và xem lịch sử.
        </p>
      </header>

      <form
        method="GET"
        action="/admin/don-hang"
        className={styles.filterForm}
        role="search"
      >
        <div className={styles.field}>
          <label htmlFor="order-search-q" className={styles.label}>
            Tìm mã đơn hoặc số điện thoại
          </label>
          <input
            id="order-search-q"
            name="q"
            type="search"
            defaultValue={result.query.q}
            placeholder="Ví dụ: BS-261225 hoặc 0901 234 567"
            className={styles.input}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="order-filter-status" className={styles.label}>
            Trạng thái
          </label>
          <select
            id="order-filter-status"
            name="trang-thai"
            defaultValue={result.query.status}
            className={styles.select}
          >
            <option value="all">Tất cả</option>
            {ORDER_STATUS_VALUES.map((status) => (
              <option key={status} value={status}>
                {ORDER_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.filterActions}>
          <button type="submit" className={styles.secondaryButton}>
            Tìm lọc
          </button>
          {result.query.q || result.query.status !== "all" ? (
            <Link href="/admin/don-hang" className={styles.textLink}>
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
          <p className={adminStyles.stateTitle}>Chưa tải được danh sách đơn</p>
          <p className={adminStyles.stateText}>{result.error}</p>
        </div>
      ) : result.items.length === 0 ? (
        <div className={adminStyles.stateCard}>
          <p className={adminStyles.stateTitle}>
            {result.query.q || result.query.status !== "all"
              ? "Không có đơn nào khớp bộ lọc"
              : "Chưa có đơn hàng nào"}
          </p>
          <p className={adminStyles.stateText}>
            {result.query.q || result.query.status !== "all"
              ? "Thử đổi từ khóa tìm kiếm hoặc bỏ lọc trạng thái."
              : "Đơn khách đặt sẽ hiện tại đây."}
          </p>
        </div>
      ) : (
        <>
          <p className={adminStyles.countText} role="status">
            Tổng {result.total} đơn · Trang {result.page} /{" "}
            {result.totalPages}
          </p>

          <ul className={adminStyles.cardList} aria-label="Danh sách đơn hàng">
            {result.items.map((item) => (
              <li key={item.id}>
                <article className={adminStyles.orderCard}>
                  <div className={adminStyles.orderCardHeader}>
                    <Link
                      href={`/admin/don-hang/${item.id}`}
                      className={`${adminStyles.orderCode} ${styles.orderCodeLink}`}
                    >
                      {item.code}
                    </Link>
                    {item.isDemo ? <span className={styles.subText}>Đơn thử</span> : null}
                    <span className={orderStatusBadgeClass(item.status)}>
                      {ORDER_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <dl className={adminStyles.orderMeta}>
                    <div className={adminStyles.metaRow}>
                      <dt>Người nhận</dt>
                      <dd>
                        {item.recipientName ?? "Chưa có tên"}
                        {item.recipientPhone
                          ? ` · ${item.recipientPhone}`
                          : ""}
                      </dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Cách nhận</dt>
                      <dd>
                        {item.delivery
                          ? DELIVERIES[item.delivery]
                          : "Chưa rõ"}
                      </dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Giờ đặt</dt>
                      <dd>{formatVietnamDateTime(item.createdAt)}</dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Thanh toán</dt>
                      <dd>
                        {PAYMENT_METHOD_LABELS[item.paymentMethod]}
                      </dd>
                    </div>
                    <div className={adminStyles.metaRow}>
                      <dt>Tổng tiền</dt>
                      <dd className={`price ${adminStyles.orderTotal}`}>
                        {formatVnd(item.total)}
                      </dd>
                    </div>
                  </dl>
                  <Link
                    href={`/admin/don-hang/${item.id}`}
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
                  <th scope="col">Người nhận</th>
                  <th scope="col">Cách nhận</th>
                  <th scope="col">Giờ đặt</th>
                  <th scope="col">Thanh toán</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col" className={adminStyles.alignRight}>
                    Tổng tiền
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link
                        href={`/admin/don-hang/${item.id}`}
                        className={`${adminStyles.orderCode} ${styles.orderCodeLink}`}
                      >
                        {item.code}
                      </Link>
                      {item.isDemo ? <span className={styles.subText}>Đơn thử</span> : null}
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
                      {item.delivery ? DELIVERIES[item.delivery] : "Chưa rõ"}
                    </td>
                    <td>{formatVietnamDateTime(item.createdAt)}</td>
                    <td>{PAYMENT_METHOD_LABELS[item.paymentMethod]}</td>
                    <td>
                      <span className={orderStatusBadgeClass(item.status)}>
                        {ORDER_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                    <td className={`price ${adminStyles.alignRight}`}>
                      <strong>{formatVnd(item.total)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.totalPages > 1 ? (
            <nav
              className={styles.pagination}
              aria-label="Phân trang đơn hàng"
            >
              {result.page > 1 ? (
                <Link
                  href={orderListHref(result.query, {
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
                  href={orderListHref(result.query, {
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
