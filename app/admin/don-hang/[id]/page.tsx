import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import adminStyles from "../../admin.module.css";
import styles from "../orders.module.css";
import {
  formatVietnamDateTime,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  requireAdminOrRedirect,
} from "@/lib/admin";
import { getAdminOrderDetail } from "@/lib/admin-orders";
import { INSPECTABLE_STATUSES, listInspections } from "@/lib/inspection-service";
import { formatVnd } from "@/lib/money";
import { DELIVERIES } from "@/lib/shipping";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";
import { OrderStatusControls } from "../order-status-controls";
import { orderStatusBadgeClass } from "../status-badge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chi tiết đơn — Quản trị",
  robots: { index: false, follow: false },
};

type OrderDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function AdminOrderDetailPage({
  params,
}: OrderDetailPageProps) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ dựa vào layout.
  await requireAdminOrRedirect(supabase, `/admin/don-hang/${id}`);

  const result = await getAdminOrderDetail(
    supabase,
    createServiceSupabaseClient,
    id,
  );

  if (!result.ok) {
    if (result.notFound) {
      notFound();
    }
    return (
      <div
        className={`${adminStyles.stateCard} ${adminStyles.stateCardError}`}
        role="alert"
      >
        <p className={adminStyles.stateTitle}>Chưa tải được thông tin đơn</p>
        <p className={adminStyles.stateText}>{result.error}</p>
      </div>
    );
  }

  const { order } = result;
  // Không đọc được phiếu kiểm thì đơn vẫn phải mở được.
  const sheets = await listInspections(supabase, createServiceSupabaseClient, {
    orderId: order.id,
  }).catch((error: unknown) => {
    console.error(error);
    return [];
  });
  const address = order.address?.trim()
    ? order.address
    : order.delivery === "tai_tiem"
      ? "Nhận tại tiệm"
      : "Chưa có địa chỉ";
  const note = order.note?.trim() ? order.note : "Không có ghi chú";

  return (
    <div className={styles.page}>
      <header className={adminStyles.pageHeader}>
        <Link href="/admin/don-hang" className={styles.textLink}>
          ← Danh sách đơn
        </Link>
        <p className={adminStyles.eyebrow}>Chi tiết đơn</p>
        <div className={adminStyles.pageTitleRow}>
          <h1 className={adminStyles.pageTitle}>Đơn {order.code}</h1>
          <span className={orderStatusBadgeClass(order.status)}>
            {ORDER_STATUS_LABELS[order.status]}
          </span>
        </div>
        <p className={adminStyles.pageDesc}>
          Đặt lúc {formatVietnamDateTime(order.createdAt)} · Thanh toán{" "}
          {PAYMENT_METHOD_LABELS[order.paymentMethod]}
          {order.isDemo ? " · Đơn thử, tự xóa sau 7 ngày" : null}
        </p>
      </header>

      <div className={styles.detailGrid}>
        <div className={styles.column}>
          <section
            className={styles.panel}
            aria-labelledby="order-recipient-heading"
          >
            <h2 id="order-recipient-heading" className={styles.panelTitle}>
              Thông tin nhận hàng
            </h2>
            <dl className={styles.infoList}>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Người nhận</dt>
                <dd className={styles.infoValue}>
                  {order.recipientName ?? "Chưa có thông tin"}
                </dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Số điện thoại</dt>
                <dd className={styles.infoValue}>
                  {order.recipientPhone ?? "Chưa có thông tin"}
                </dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Cách nhận</dt>
                <dd className={styles.infoValue}>
                  {order.delivery ? DELIVERIES[order.delivery] : "Chưa rõ"}
                </dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Địa chỉ</dt>
                <dd className={styles.infoValue}>{address}</dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Ghi chú</dt>
                <dd className={styles.infoValue}>{note}</dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Thanh toán</dt>
                <dd className={styles.infoValue}>
                  {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                </dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Giờ đặt</dt>
                <dd className={styles.infoValue}>
                  {formatVietnamDateTime(order.createdAt)}
                </dd>
              </div>
            </dl>
          </section>

          <section
            className={styles.panel}
            aria-labelledby="order-items-heading"
          >
            <h2 id="order-items-heading" className={styles.panelTitle}>
              Món trong đơn
            </h2>
            {order.items.length === 0 ? (
              <p className={styles.emptyText}>Đơn không có món nào.</p>
            ) : (
              <ul className={styles.itemsList} aria-label="Món trong đơn">
                {order.items.map((item) => (
                  <li key={item.id} className={styles.itemRow}>
                    <div className={styles.itemTop}>
                      <p className={styles.itemName}>
                        {item.productName} — {item.variantName}
                      </p>
                      <p className={`price ${styles.itemLineTotal}`}>
                        {formatVnd(item.lineTotal)}
                      </p>
                    </div>
                    <p className={styles.itemSku}>SKU: {item.sku}</p>
                    <p className={styles.itemMeta}>
                      {item.quantity} × {formatVnd(item.unitPrice)}
                    </p>
                    {sheets
                      .filter((sheet) => sheet.orderItemId === item.id)
                      .map((sheet) => (
                        <p key={sheet.id} className={styles.itemMeta}>
                          <Link
                            href={`/admin/phieu-kiem/${sheet.id}`}
                            className={styles.textLink}
                          >
                            Phiếu kiểm {formatVietnamDateTime(sheet.createdAt)}
                          </Link>
                        </p>
                      ))}
                    {INSPECTABLE_STATUSES.includes(order.status) ? (
                      <Link
                        href={`/admin/phieu-kiem/moi?mon=${item.id}`}
                        className={styles.textLink}
                      >
                        Lập phiếu kiểm
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            <dl className={styles.totals}>
              <div className={styles.totalRow}>
                <dt>Tạm tính</dt>
                <dd className="price">{formatVnd(order.subtotal)}</dd>
              </div>
              <div className={styles.totalRow}>
                <dt>Phí giao</dt>
                <dd className="price">{formatVnd(order.shippingFee)}</dd>
              </div>
              <div className={`${styles.totalRow} ${styles.grandTotal}`}>
                <dt>Tổng cộng</dt>
                <dd className="price">{formatVnd(order.total)}</dd>
              </div>
            </dl>
          </section>
        </div>

        <div className={styles.column}>
          {order.paymentMethod === "chuyen_khoan" || order.payments.length > 0 ? (
            <section
              className={styles.panel}
              aria-labelledby="order-payments-heading"
            >
              <h2 id="order-payments-heading" className={styles.panelTitle}>
                Thanh toán
              </h2>
              <p className={styles.panelHint}>
                Giao dịch chuyển khoản do payOS xác nhận bằng chữ ký. Không lưu
                tên hay số tài khoản người chuyển.
              </p>
              {order.payments.length === 0 ? (
                <p className={styles.emptyText}>
                  Chưa nhận được chuyển khoản nào.
                </p>
              ) : (
                <ul
                  className={styles.paymentList}
                  aria-label="Các lần nhận thanh toán"
                >
                  {order.payments.map((payment) => (
                    <li key={payment.id} className={styles.paymentRow}>
                      <div className={styles.paymentTop}>
                        <p className={styles.paymentAmount}>
                          {formatVnd(payment.amount)}
                        </p>
                        <time
                          dateTime={payment.paidAt}
                          className={styles.historyTime}
                        >
                          {formatVietnamDateTime(payment.paidAt)}
                        </time>
                      </div>
                      <p className={styles.paymentRef}>
                        Mã giao dịch: {payment.reference}
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              <dl className={styles.totals}>
                <div className={styles.totalRow}>
                  <dt>Đã nhận</dt>
                  <dd className="price">
                    {formatVnd(order.paymentSummary.received)}
                  </dd>
                </div>
                <div className={`${styles.totalRow} ${styles.grandTotal}`}>
                  <dt>Tổng đơn</dt>
                  <dd className="price">
                    {formatVnd(order.paymentSummary.total)}
                  </dd>
                </div>
              </dl>

              {/* Khách đổi sang COD rồi vẫn quét mã QR cũ. */}
              {order.paymentMethod === "cod" ? (
                <p
                  className={`${styles.alert} ${styles.alertError}`}
                  role="alert"
                >
                  Đơn COD nhưng khách đã chuyển khoản{" "}
                  {formatVnd(order.paymentSummary.received)}. Chỉ thu phần còn
                  thiếu khi giao hàng.
                </p>
              ) : null}

              {order.paymentSummary.warnings.map((warning) => {
                let message = "";
                if (warning === "short") {
                  message = `Thiếu ${formatVnd(order.paymentSummary.shortfall)} so với tổng đơn.`;
                } else if (warning === "over") {
                  message = `Nhận thừa ${formatVnd(order.paymentSummary.overpaid)} so với tổng đơn.`;
                } else {
                  message = `Đã nhận ${order.paymentSummary.count} lần thanh toán cho đơn này, cần kiểm tra lại.`;
                }
                return (
                  <p
                    key={warning}
                    className={`${styles.alert} ${styles.alertError}`}
                    role="alert"
                  >
                    {message}
                  </p>
                );
              })}
            </section>
          ) : null}

          <OrderStatusControls
            orderId={order.id}
            status={order.status}
            delivery={order.delivery}
          />

          <section
            className={styles.panel}
            aria-labelledby="order-history-heading"
          >
            <h2 id="order-history-heading" className={styles.panelTitle}>
              Lịch sử đơn
            </h2>
            {order.events.length === 0 ? (
              <p className={styles.emptyText}>
                Chưa có thay đổi trạng thái nào.
              </p>
            ) : (
              <ol
                className={styles.historyList}
                aria-label="Lịch sử đổi trạng thái"
              >
                {order.events.map((event) => (
                  <li key={event.id} className={styles.historyRow}>
                    <div className={styles.historyTop}>
                      <p className={styles.historyTransition}>
                        {ORDER_STATUS_LABELS[event.fromStatus]} →{" "}
                        {ORDER_STATUS_LABELS[event.toStatus]}
                      </p>
                      <time
                        dateTime={event.createdAt}
                        className={styles.historyTime}
                      >
                        {formatVietnamDateTime(event.createdAt)}
                      </time>
                    </div>
                    <p className={styles.historyActor}>
                      Người thực hiện: {event.actorName}
                    </p>
                    {event.note ? (
                      <p className={styles.historyNote}>
                        Lý do: {event.note}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
