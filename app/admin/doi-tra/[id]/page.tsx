import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import adminStyles from "../../admin.module.css";
import {
  formatVietnamDateTime,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  requireAdminOrRedirect,
} from "@/lib/admin";
import {
  getAdminReturnDetail,
  type AdminReturnDetail,
} from "@/lib/admin-returns";
import { formatVnd } from "@/lib/money";
import {
  KEN_SAO_NOTE,
  REFUND_METHOD_LABELS,
  RETURN_MAX_PHOTO_BYTES,
  RETURN_MAX_PHOTOS,
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  type ReturnReason,
} from "@/lib/returns";
import { DELIVERIES } from "@/lib/shipping";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";
import { ReturnControls } from "./return-controls";
import styles from "../returns.module.css";
import { returnStatusBadgeClass } from "../status-badge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chi tiết đổi trả — Quản trị",
  robots: { index: false, follow: false },
};

type ReturnDetailPageProps = {
  params: Promise<{ id: string }>;
};

function reasonBadge(reason: ReturnReason) {
  if (reason === "doi_y") {
    return (
      <span className={`${styles.markerBadge} ${styles.markerDanger}`}>
        Lý do: Đổi ý
      </span>
    );
  }
  return (
    <span className={`${styles.markerBadge} ${styles.markerNeutral}`}>
      Lý do: {RETURN_REASON_LABELS[reason]}
    </span>
  );
}

function ProcessingSummary({ request }: { request: AdminReturnDetail }) {
  const hasAny =
    request.reviewedAt ||
    request.receivedAt ||
    request.refundedAt ||
    request.status === "tu_choi" ||
    request.status === "da_hoan_tien";
  if (!hasAny) {
    return <p className={styles.emptyText}>Chưa có xử lý nào.</p>;
  }

  return (
    <dl className={styles.infoList}>
      {request.reviewedAt ? (
        <div className={styles.infoRow}>
          <dt className={styles.infoLabel}>
            {request.status === "tu_choi" || request.reviewNote
              ? "Duyệt / từ chối"
              : "Duyệt yêu cầu"}
          </dt>
          <dd className={styles.infoValue}>
            {request.reviewedBy ?? "Không rõ người duyệt"} ·{" "}
            {formatVietnamDateTime(request.reviewedAt)}
            {request.reviewNote ? (
              <>
                <br />
                Ghi chú: {request.reviewNote}
              </>
            ) : null}
          </dd>
        </div>
      ) : null}
      {request.receivedAt ? (
        <div className={styles.infoRow}>
          <dt className={styles.infoLabel}>Nhận lại hàng</dt>
          <dd className={styles.infoValue}>
            {request.receivedBy ?? "Không rõ người nhận"} ·{" "}
            {formatVietnamDateTime(request.receivedAt)}
            {request.receiveNote ? (
              <>
                <br />
                Ghi chú: {request.receiveNote}
              </>
            ) : null}
          </dd>
        </div>
      ) : null}
      {request.refundedAt ? (
        <div className={styles.infoRow}>
          <dt className={styles.infoLabel}>Hoàn tiền</dt>
          <dd className={styles.infoValue}>
            <strong className="price">
              {request.refundAmount !== null
                ? formatVnd(request.refundAmount)
                : "Chưa rõ số tiền"}
            </strong>
            {request.refundMethod
              ? ` qua ${REFUND_METHOD_LABELS[request.refundMethod]}`
              : ""}
            <br />
            {request.refundedBy ?? "Không rõ người hoàn"} ·{" "}
            {formatVietnamDateTime(request.refundedAt)}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

export default async function AdminReturnDetailPage({
  params,
}: ReturnDetailPageProps) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ dựa vào layout.
  await requireAdminOrRedirect(supabase, `/admin/doi-tra/${id}`);

  const result = await getAdminReturnDetail(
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
        <p className={adminStyles.stateTitle}>
          Chưa tải được yêu cầu đổi trả
        </p>
        <p className={adminStyles.stateText}>{result.error}</p>
      </div>
    );
  }

  const request = result.request;
  const order = request.order;
  const address = order.address?.trim()
    ? order.address
    : order.delivery === "tai_tiem"
      ? "Nhận tại tiệm"
      : "Chưa có địa chỉ";
  const note = order.note?.trim() ? order.note : "Không có ghi chú";

  return (
    <div className={styles.page}>
      <header className={adminStyles.pageHeader}>
        <Link href="/admin/doi-tra" className={styles.textLink}>
          ← Danh sách yêu cầu đổi trả
        </Link>
        <p className={adminStyles.eyebrow}>Chi tiết yêu cầu đổi trả</p>
        <div className={adminStyles.pageTitleRow}>
          <h1 className={adminStyles.pageTitle}>
            Đơn {order.code}
          </h1>
          <span className={returnStatusBadgeClass(request.status)}>
            {RETURN_STATUS_LABELS[request.status]}
          </span>
        </div>
        <p className={adminStyles.pageDesc}>
          Gửi lúc {formatVietnamDateTime(request.createdAt)} ·{" "}
          {RETURN_REASON_LABELS[request.reason]}
        </p>
      </header>

      {request.isDoiY ? (
        <p role="note" className={`${styles.alert} ${styles.formAlertError}`}>
          Lý do khách chọn: <strong>Đổi ý</strong>. Kiểm tra kỹ tình trạng hàng
          và chính sách đổi trả trước khi duyệt.
        </p>
      ) : null}

      {request.hasKenSao ? (
        <p role="note" className={styles.alert}>
          <strong>Có món thuộc danh mục Kèn &amp; Sáo:</strong> {KEN_SAO_NOTE}.
        </p>
      ) : null}

      <div className={styles.detailGrid}>
        <div className={styles.column}>
          <section className={styles.panel} aria-labelledby="return-order-heading">
            <h2 id="return-order-heading" className={styles.panelTitle}>
              Đơn hàng & người gửi
            </h2>
            <dl className={styles.infoList}>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Mã đơn</dt>
                <dd className={styles.infoValue}>
                  <Link
                    href={`/admin/don-hang/${order.id}`}
                    className={styles.textLink}
                  >
                    {order.code} →
                  </Link>
                </dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Trạng thái đơn</dt>
                <dd className={styles.infoValue}>
                  {ORDER_STATUS_LABELS[order.status]}
                </dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Người nhận</dt>
                <dd className={styles.infoValue}>
                  {order.recipientName ?? "Chưa có thông tin"}
                  {order.recipientPhone
                    ? ` · ${order.recipientPhone}`
                    : ""}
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
                <dt className={styles.infoLabel}>Ghi chú đơn</dt>
                <dd className={styles.infoValue}>{note}</dd>
              </div>
              <div className={styles.infoRow}>
                <dt className={styles.infoLabel}>Thanh toán</dt>
                <dd className={styles.infoValue}>
                  {PAYMENT_METHOD_LABELS[order.paymentMethod]} · Tổng đơn{" "}
                  <span className="price">{formatVnd(order.total)}</span>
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

          <section className={styles.panel} aria-labelledby="return-reason-heading">
            <h2 id="return-reason-heading" className={styles.panelTitle}>
              Lý do & mô tả của khách
            </h2>
            <div>{reasonBadge(request.reason)}</div>
            <p className={styles.descriptionBox}>{request.description}</p>
          </section>

          <section className={styles.panel} aria-labelledby="return-items-heading">
            <h2 id="return-items-heading" className={styles.panelTitle}>
              Món khách trả
            </h2>
            {request.items.length === 0 ? (
              <p className={styles.emptyText}>Yêu cầu không có món nào.</p>
            ) : (
              <ul className={styles.itemsList}>
                {request.items.map((item) => (
                  <li key={item.id} className={styles.itemRow}>
                    <div className={styles.itemTop}>
                      <p className={styles.itemName}>
                        {item.productName} — {item.variantName}
                      </p>
                      <p className={`price ${styles.itemLineTotal}`}>
                        {formatVnd(item.quantity * item.unitPrice)}
                      </p>
                    </div>
                    <p className={styles.itemSku}>SKU: {item.sku}</p>
                    <p className={styles.itemMeta}>
                      Trả {item.quantity} / đã mua {item.purchasedQuantity} ·{" "}
                      {formatVnd(item.unitPrice)} mỗi món
                    </p>
                    {item.restockQuantity !== null &&
                    item.damagedQuantity !== null ? (
                      <p className={styles.itemMeta}>
                        Đã nhận: bán lại {item.restockQuantity}, hỏng{" "}
                        {item.damagedQuantity}
                      </p>
                    ) : null}
                    {item.isKenSao ? (
                      <p
                        className={`${styles.markerBadge} ${styles.markerWarning}`}
                      >
                        Kèn &amp; Sáo: nhạc cụ đặt lên miệng, kiểm tra vệ sinh trước
                        khi nhận
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <dl className={styles.totals}>
              <div className={styles.totalRow}>
                <dt>Phí giao trong đơn</dt>
                <dd className="price">{formatVnd(order.shippingFee)}</dd>
              </div>
              <div className={`${styles.totalRow} ${styles.grandTotal}`}>
                <dt>Hoàn tối đa</dt>
                <dd className="price">{formatVnd(request.maxRefundable)}</dd>
              </div>
            </dl>
            <p className={styles.panelHint}>
              Hoàn tối đa = giá trị các món khách trả + phí giao chưa hoàn.
            </p>
          </section>

          <section className={styles.panel} aria-labelledby="return-photos-heading">
            <h2 id="return-photos-heading" className={styles.panelTitle}>
              Ảnh khách gửi
            </h2>
            <p className={styles.panelHint}>
              Tối đa {RETURN_MAX_PHOTOS} ảnh, tổng tối đa{" "}
              {RETURN_MAX_PHOTO_BYTES / (1024 * 1024)} MB. Ảnh trong bucket
              riêng tư, đường dẫn ký có hạn ngắn.
            </p>
            {request.photos.length === 0 ? (
              <p className={styles.emptyText}>Không có ảnh kèm theo.</p>
            ) : (
              <div className={styles.photosGrid}>
                {request.photos.map((photo) => (
                  <figure key={photo.index} className={styles.photoFigure}>
                    {photo.url ? (
                      <a
                        href={photo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.photoLink}
                        aria-label={`Mở ảnh ${photo.index} kích thước đầy đủ`}
                      >
                        <Image
                          src={photo.url}
                          alt={`Ảnh tình trạng hàng ${photo.index}`}
                          width={320}
                          height={320}
                          unoptimized
                          className={styles.photoImg}
                        />
                      </a>
                    ) : (
                      <div className={styles.photoMissing}>
                        Không mở được ảnh {photo.index}.
                      </div>
                    )}
                    <figcaption className={styles.subText}>
                      Ảnh {photo.index}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className={styles.column}>
          <ReturnControls
            returnId={request.id}
            status={request.status}
            items={request.items.map((item) => ({
              id: item.id,
              productName: item.productName,
              variantName: item.variantName,
              quantity: item.quantity,
            }))}
            maxRefundable={request.maxRefundable}
          />

          <section className={styles.panel} aria-labelledby="return-result-heading">
            <h2 id="return-result-heading" className={styles.panelTitle}>
              Kết quả xử lý
            </h2>
            <ProcessingSummary request={request} />
            <p className={styles.panelHint}>
              Nhận lại hàng và hoàn tiền là hai bước riêng: nhận hàng cộng tồn
              phần bán lại được; hoàn tiền chỉ ghi sổ, không tự chuyển tiền.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
