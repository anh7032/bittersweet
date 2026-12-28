import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "../../dat-hang/checkout.module.css";
import {
  formatVietnamDateTime,
  ORDER_STATUS_LABELS,
  type OrderStatus,
} from "@/lib/admin";
import { formatVnd } from "@/lib/money";
import { loadMyRecipient, loadOrderSummary } from "@/lib/orders";
import { DELIVERIES, type Delivery } from "@/lib/shipping";
import { SHOP } from "@/lib/shop";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Đơn hàng",
  robots: { index: false },
  // Link này mở được đơn, nên không gửi nó sang trang khác.
  referrer: "no-referrer",
};

const PAYMENT_NOTES: Partial<Record<OrderStatus, string>> = {
  da_xac_nhan: "Tiệm đã nhận được tiền chuyển khoản và đang chuẩn bị hàng.",
  het_han:
    "Đơn đã hết thời gian giữ hàng. Bạn đừng chuyển tiền cho đơn này nữa; nếu đã lỡ chuyển, bạn gọi tiệm nhé.",
  can_xu_ly:
    "Tiệm đang kiểm tra khoản tiền bạn chuyển và sẽ gọi lại cho bạn.",
};

export default async function OrderPage({ params }: PageProps<"/don-hang/[id]">) {
  const { id } = await params;
  const order = await loadOrderSummary(id);
  if (!order) notFound();
  const recipient = await loadMyRecipient(await createServerSupabaseClient(), id);

  const pickup = order.delivery === "tai_tiem";
  const waiting = order.status === "cho_thanh_toan";
  const paymentNote =
    order.payment_method === "chuyen_khoan" ? PAYMENT_NOTES[order.status] : null;

  return (
    <section className={`container ${styles.section}`}>
      <h1 className={styles.title}>Đơn {order.code}</h1>
      <div className={styles.layout}>
        <div className={styles.group}>
          <p>
            Trạng thái: <strong>{ORDER_STATUS_LABELS[order.status]}</strong>
          </p>
          {order.is_demo ? (
            <p>
              <strong>Đây là đơn thử.</strong> Tiệm không giao hàng và không thu
              tiền. Thông tin người nhận tự xóa sau 7 ngày.
            </p>
          ) : null}
          {paymentNote ? <p>{paymentNote}</p> : null}
          <p className={styles.muted}>
            Đặt lúc {formatVietnamDateTime(order.created_at)}
            {order.delivery
              ? `. ${DELIVERIES[order.delivery as Delivery]}`
              : null}
          </p>
          {pickup && !order.is_demo ? (
            <p>
              Tới nhận tại {SHOP.address}. Mở cửa {SHOP.hours}.
            </p>
          ) : null}
          {recipient ? (
            <p>
              Người nhận: {recipient.recipient_name}, {recipient.recipient_phone}
              {recipient.address ? `. Giao tới ${recipient.address}` : null}
              {recipient.note ? `. Ghi chú: ${recipient.note}` : null}
            </p>
          ) : null}
          <p>
            Lưu lại mã đơn để <Link href="/tra-cuu">tra cứu</Link> sau này.
            {order.is_demo ? null : (
              <>
                {" "}
                Cần đổi thông tin hay hủy đơn, bạn gọi{" "}
                <a href={SHOP.phoneHref}>{SHOP.phone}</a>.
              </>
            )}
          </p>
          <p>
            {waiting ? (
              <Link href={`/thanh-toan/${id}`} className={styles.primaryAction}>
                Mở mã QR để chuyển khoản
              </Link>
            ) : (
              <Link href="/nhac-cu" className={styles.primaryAction}>
                Xem tiếp nhạc cụ
              </Link>
            )}
          </p>
          {order.status === "hoan_tat" || order.status === "doi_tra" ? (
            <p>
              <Link href={`/don-hang/${id}/doi-tra`}>Yêu cầu đổi trả</Link>
            </p>
          ) : null}
        </div>

        <section className={styles.summary} aria-labelledby="mon-da-dat">
          <h2 id="mon-da-dat" className={styles.heading}>
            Món đã đặt
          </h2>
          <ul className={styles.items}>
            {order.order_items.map((item) => (
              <li key={item.id}>
                <span>
                  {item.quantity} × {item.product_name}, {item.variant_name}
                </span>
                <span className="price">{formatVnd(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className={styles.totals}>
            <div>
              <dt>Phí giao</dt>
              <dd className="price">
                {order.shipping_fee === 0
                  ? "Miễn phí"
                  : formatVnd(order.shipping_fee)}
              </dd>
            </div>
            <div className={styles.grandTotal}>
              <dt>Tổng cộng</dt>
              <dd className="price">{formatVnd(order.total)}</dd>
            </div>
          </dl>
          {order.payment_method === "cod" && !order.is_demo ? (
            <p className={styles.muted}>
              {pickup
                ? "Trả tiền khi tới tiệm nhận hàng."
                : "Trả tiền mặt khi nhận hàng."}
            </p>
          ) : null}
        </section>
      </div>
    </section>
  );
}
