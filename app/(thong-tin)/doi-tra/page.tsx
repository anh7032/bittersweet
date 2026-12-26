import type { Metadata } from "next";
import Link from "next/link";
import { SHOP } from "@/lib/shop";
import styles from "../info-page.module.css";

export const metadata: Metadata = {
  title: "Đổi trả",
  description: "Chính sách đổi trả và hoàn tiền dự kiến của Bittersweet, tiệm nhạc cụ.",
};

export default function DoiTraPage() {
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>Chính sách đổi trả</h1>
        <p className={styles.lead}>
          Khung chính sách đổi trả và hoàn tiền cho nhạc cụ mua tại Bittersweet. Các mốc
          thời gian và điều kiện cụ thể sẽ được chủ tiệm chốt trước khi mở bán.
        </p>
      </header>

      <section className={styles.block} aria-labelledby="dieu-kien-doi-tra">
        <h2 id="dieu-kien-doi-tra">Thời hạn và điều kiện đổi trả</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Số ngày được yêu cầu đổi trả</dt>
            <dd>{SHOP.returnDays} ngày kể từ ngày nhận hàng</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Điều kiện về tình trạng hàng hóa, hộp, phụ kiện</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Quy định riêng với hàng cũ / đã qua sử dụng</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="nhac-cu-dat-len-mieng">
        <h2 id="nhac-cu-dat-len-mieng">Nhạc cụ đặt lên miệng (kèn, sáo...)</h2>
        <p>
          Vì lý do vệ sinh, các nhạc cụ tiếp xúc trực tiếp với miệng có điều kiện đổi trả
          riêng so với nhạc cụ khác.
        </p>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Điều kiện áp dụng (niêm phong / lỗi kỹ thuật)</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="chi-phi-hoan-tien">
        <h2 id="chi-phi-hoan-tien">Chi phí gửi trả và hoàn tiền</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Bên chịu phí vận chuyển khi đổi trả</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Phương thức hoàn tiền</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Thời hạn hoàn tiền</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="quy-trinh-doi-tra">
        <h2 id="quy-trinh-doi-tra">Quy trình xử lý đổi trả</h2>
        <ol className={styles.list}>
          <li>
            Mở trang đơn hàng (từ link đơn, tài khoản hoặc <Link href="/tra-cuu">tra cứu đơn</Link>),
            bấm “Yêu cầu đổi trả”, ghi lý do và gửi ảnh tình trạng món.
          </li>
          <li>Tiệm kiểm tra điều kiện và phản hồi xác nhận hướng xử lý.</li>
          <li>Nhận lại nhạc cụ, kiểm tra thực tế so với ảnh và phiếu kiểm ban đầu.</li>
          <li>Thực hiện đổi sang sản phẩm khác hoặc hoàn tiền theo phương thức đã chốt.</li>
        </ol>
        <p>
          Đầu mối tiếp nhận yêu cầu đổi trả: <a href={SHOP.phoneHref}>{SHOP.phone}</a>
        </p>
      </section>

      <p className={styles.legalNote}>
        Tham chiếu pháp lý: theo Khoản 3 Điều 38 Luật Bảo vệ quyền lợi người tiêu dùng 2023
        (19/2023/QH15), nếu bên bán cung cấp không chính xác hoặc không đầy đủ thông tin
        bắt buộc trong giao dịch từ xa, người tiêu dùng có quyền đơn phương chấm dứt hợp
        đồng trong thời hạn 30 ngày kể từ ngày giao kết mà không chịu chi phí (trừ phần đã
        sử dụng), và bên bán phải hoàn trả tiền đã thanh toán trong thời hạn 30 ngày kể từ
        ngày nhận thông báo. Đây chỉ là tóm tắt tham chiếu, không thay thế tư vấn pháp lý.
      </p>
    </>
  );
}
