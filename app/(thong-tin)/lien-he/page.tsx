import type { Metadata } from "next";
import styles from "../info-page.module.css";

export const metadata: Metadata = {
  title: "Liên hệ",
  description: "Thông tin liên hệ và tiếp nhận phản ánh của Bittersweet, tiệm nhạc cụ.",
};

export default function LienHePage() {
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>Liên hệ</h1>
        <p className={styles.lead}>
          Các kênh liên hệ chính thức của Bittersweet đang được hoàn thiện trước khi mở
          bán hàng thật.
        </p>
      </header>

      <section className={styles.block} aria-labelledby="kenh-lien-he">
        <h2 id="kenh-lien-he">Thông tin liên hệ</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Địa chỉ tiệm</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Số điện thoại</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Email hỗ trợ</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Giờ mở cửa</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Kênh nhắn tin chính thức</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="tiep-nhan-phan-anh">
        <h2 id="tiep-nhan-phan-anh">Tiếp nhận phản ánh, khiếu nại</h2>
        <p>
          Khi mở bán, khách hàng có thể gửi phản ánh kèm mã đơn hàng (nếu có), mô tả vấn
          đề và ảnh/video minh họa để tiệm đối chiếu nhanh.
        </p>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Đầu mối tiếp nhận khiếu nại</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Thời hạn phản hồi dự kiến</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <p className={styles.legalNote}>
        Ghi chú: trong giai đoạn chạy thử, vui lòng không gửi thông tin cá nhân nhạy cảm
        hoặc chuyển khoản qua bất kỳ nguồn nào chưa được công bố chính thức tại đây.
      </p>
    </>
  );
}
