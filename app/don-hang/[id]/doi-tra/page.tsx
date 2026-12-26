import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import base from "../../../dat-hang/checkout.module.css";
import { formatVietnamDateTime } from "@/lib/admin";
import { formatVnd } from "@/lib/money";
import {
  loadCustomerReturnPage,
  type CustomerReturnRequest,
} from "@/lib/return-service";
import {
  isReturnOpen,
  REFUND_METHOD_LABELS,
  RETURN_ALL_RETURNED_MESSAGE,
  RETURN_EXPIRED_MESSAGE,
  RETURN_NOT_COMPLETED_MESSAGE,
  RETURN_OPEN_EXISTS_MESSAGE,
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  RETURN_WINDOW_DAYS,
  returnStatusTone,
  type ReturnStatus,
  type ReturnStatusTone,
} from "@/lib/returns";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import { ReturnForm } from "./return-form";
import styles from "./returns.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Yêu cầu đổi trả",
  robots: { index: false },
  referrer: "no-referrer",
};

const TONE_CLASS: Record<ReturnStatusTone, string> = {
  pending: styles.statusPending,
  approved: styles.statusApproved,
  rejected: styles.statusRejected,
  received: styles.statusReceived,
  done: styles.statusDone,
};

function statusBadgeClass(status: ReturnStatus): string {
  return `${styles.statusBadge} ${TONE_CLASS[returnStatusTone(status)]}`;
}

type ReturnPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ReturnRequestPage({ params }: ReturnPageProps) {
  const { id } = await params;
  const data = await loadCustomerReturnPage(
    createServiceSupabaseClient(),
    id,
  );
  if (!data) notFound();

  const openRequest = data.requests.find((request) =>
    isReturnOpen(request.status),
  );
  const eligibleItems = data.items.filter(
    (item) => item.remainingQuantity > 0,
  );
  const allReturned = data.items.length > 0 && eligibleItems.length === 0;
  const itemNames = new Map(
    data.items.map((item) => [
      item.id,
      `${item.productName} — ${item.variantName}`,
    ]),
  );
  const canSubmit =
    data.order.status === "hoan_tat" &&
    data.order.windowOpen &&
    !openRequest &&
    !allReturned;

  function renderRequest(request: CustomerReturnRequest) {
    return (
      <li key={request.id} className={styles.requestCard}>
        <div className={styles.requestHeader}>
          <span className={statusBadgeClass(request.status)}>
            {RETURN_STATUS_LABELS[request.status]}
          </span>
          <time className={base.muted} dateTime={request.createdAt}>
            Gửi lúc {formatVietnamDateTime(request.createdAt)}
          </time>
        </div>
        <p>
          Lý do: <strong>{RETURN_REASON_LABELS[request.reason]}</strong>
        </p>
        <p className={styles.requestDesc}>{request.description}</p>
        <ul className={styles.requestItems}>
          {request.items.map((item) => (
            <li key={item.orderItemId}>
              {item.quantity} × {itemNames.get(item.orderItemId) ?? "Món trong đơn"}
            </li>
          ))}
        </ul>
        {request.reviewNote ? (
          <p className={base.muted}>
            Ghi chú duyệt: {request.reviewNote}
          </p>
        ) : null}
        {request.receiveNote ? (
          <p className={base.muted}>
            Ghi chú nhận hàng: {request.receiveNote}
          </p>
        ) : null}
        {request.refundAmount !== null ? (
          <p>
            Đã hoàn{" "}
            <strong className="price">
              {formatVnd(request.refundAmount)}
            </strong>
            {request.refundMethod
              ? ` qua ${REFUND_METHOD_LABELS[request.refundMethod]}`
              : ""}
            {request.refundedAt
              ? ` lúc ${formatVietnamDateTime(request.refundedAt)}`
              : ""}
            .
          </p>
        ) : null}
      </li>
    );
  }

  return (
    <section className={`container ${base.section}`}>
      <p>
        <Link href={`/don-hang/${data.order.id}`} className={base.muted}>
          ← Quay lại đơn {data.order.code}
        </Link>
      </p>
      <h1 className={base.title}>Yêu cầu đổi trả</h1>
      <p className={base.muted}>
        Đơn {data.order.code}. Gửi yêu cầu trong vòng {RETURN_WINDOW_DAYS} ngày
        kể từ khi đơn hoàn tất.
      </p>

      <div className={base.layout}>
        <div className={base.group}>
          {openRequest ? (
            <p role="status" className={base.notice}>
              {RETURN_OPEN_EXISTS_MESSAGE}
            </p>
          ) : !canSubmit ? (
            allReturned ? (
              <p role="status" className={base.notice}>
                {RETURN_ALL_RETURNED_MESSAGE}
              </p>
            ) : data.order.status !== "hoan_tat" ? (
              <p role="status" className={base.notice}>
                {RETURN_NOT_COMPLETED_MESSAGE}
              </p>
            ) : !data.order.windowOpen ? (
              <p role="status" className={base.notice}>
                {RETURN_EXPIRED_MESSAGE}
              </p>
            ) : (
              <p role="status" className={base.notice}>
                {RETURN_ALL_RETURNED_MESSAGE}
              </p>
            )
          ) : (
            <>
              <p className={base.muted}>
                Chọn món cần đổi trả, mô tả tình trạng và gửi kèm tối đa 3 ảnh.
                Tiệm sẽ duyệt yêu cầu trước khi nhận lại hàng.
              </p>
              <ReturnForm orderId={data.order.id} items={eligibleItems} />
            </>
          )}
        </div>

        <aside className={base.summary} aria-labelledby="yeu-cau-da-gui">
          <h2 id="yeu-cau-da-gui" className={base.heading}>
            Yêu cầu đã gửi
          </h2>
          {data.requests.length === 0 ? (
            <p className={base.muted}>Bạn chưa gửi yêu cầu đổi trả nào.</p>
          ) : (
            <ul className={styles.requestList}>
              {data.requests.map(renderRequest)}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}
