"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { refreshPendingOrdersAction } from "./actions";
import styles from "./admin.module.css";
import {
  formatVietnamDateTime,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PENDING_ORDERS_ERROR_MESSAGE,
  type OrderStatus,
  type PendingOrder,
  type PendingOrdersResult,
} from "@/lib/admin";
import { formatVnd } from "@/lib/money";

function statusClassName(status: OrderStatus): string {
  switch (status) {
    case "can_xu_ly":
      return `${styles.statusBadge} ${styles.statusUrgent}`;
    case "da_xac_nhan":
      return `${styles.statusBadge} ${styles.statusConfirmed}`;
    case "dang_dong_goi":
      return `${styles.statusBadge} ${styles.statusPacking}`;
    default:
      return `${styles.statusBadge} ${styles.statusWaiting}`;
  }
}

type AdminOrdersViewProps = {
  initialResult: PendingOrdersResult;
};

export function AdminOrdersView({ initialResult }: AdminOrdersViewProps) {
  const [result, setResult] = useState<PendingOrdersResult>(initialResult);
  const [isPending, startTransition] = useTransition();

  function handleRefresh() {
    startTransition(async () => {
      try {
        const next = await refreshPendingOrdersAction();
        setResult(next);
      } catch {
        setResult({ ok: false, error: PENDING_ORDERS_ERROR_MESSAGE });
      }
    });
  }

  const orders: PendingOrder[] = result.ok ? result.orders : [];

  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.countText} role="status" aria-live="polite">
          {result.ok
            ? `Đang có ${orders.length} đơn cần xử lý`
            : "Chưa tải được số lượng đơn"}
        </p>
        <button
          type="button"
          className={styles.refreshButton}
          onClick={handleRefresh}
          disabled={isPending}
        >
          {isPending ? "Đang tải..." : "Làm mới"}
        </button>
      </div>

      {!result.ok ? (
        <div
          className={`${styles.stateCard} ${styles.stateCardError}`}
          role="alert"
        >
          <p className={styles.stateTitle}>Chưa tải được danh sách đơn</p>
          <p className={styles.stateText}>{result.error}</p>
        </div>
      ) : orders.length === 0 ? (
        <div className={styles.stateCard}>
          <p className={styles.stateTitle}>Chưa có đơn nào cần xử lý</p>
          <p className={styles.stateText}>
            Khi có đơn mới chờ thanh toán, đã xác nhận, đang đóng gói hoặc cần
            xử lý, danh sách sẽ hiện tại đây.
          </p>
        </div>
      ) : (
        <>
          <ul className={styles.cardList} aria-label="Danh sách đơn cần xử lý">
            {orders.map((order) => (
              <li key={order.id}>
                <article className={styles.orderCard}>
                  <div className={styles.orderCardHeader}>
                    <Link
                      href={`/admin/don-hang/${order.id}`}
                      className={`${styles.orderCode} ${styles.orderCodeLink}`}
                    >
                      {order.code}
                    </Link>
                    {order.is_demo ? <span>Đơn thử</span> : null}
                    <span className={statusClassName(order.status)}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </div>
                  <dl className={styles.orderMeta}>
                    <div className={styles.metaRow}>
                      <dt>Giờ đặt</dt>
                      <dd>{formatVietnamDateTime(order.created_at)}</dd>
                    </div>
                    <div className={styles.metaRow}>
                      <dt>Thanh toán</dt>
                      <dd>{PAYMENT_METHOD_LABELS[order.payment_method]}</dd>
                    </div>
                    <div className={styles.metaRow}>
                      <dt>Tổng tiền</dt>
                      <dd className={`price ${styles.orderTotal}`}>
                        {formatVnd(order.total)}
                      </dd>
                    </div>
                  </dl>
                </article>
              </li>
            ))}
          </ul>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Mã đơn</th>
                  <th scope="col">Giờ đặt</th>
                  <th scope="col">Thanh toán</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col" className={styles.alignRight}>
                    Tổng tiền
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Link
                        href={`/admin/don-hang/${order.id}`}
                        className={`${styles.orderCode} ${styles.orderCodeLink}`}
                      >
                        {order.code}
                      </Link>
                      {order.is_demo ? <span>Đơn thử</span> : null}
                    </td>
                    <td>{formatVietnamDateTime(order.created_at)}</td>
                    <td>{PAYMENT_METHOD_LABELS[order.payment_method]}</td>
                    <td>
                      <span className={statusClassName(order.status)}>
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </td>
                    <td className={`price ${styles.alignRight}`}>
                      <strong>{formatVnd(order.total)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
