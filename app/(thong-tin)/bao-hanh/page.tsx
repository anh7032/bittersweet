import type { Metadata } from "next";
import styles from "../info-page.module.css";

export const metadata: Metadata = {
  title: "Bảo hành",
  description: "Chính sách bảo hành nhạc cụ dự kiến của Bittersweet, tiệm nhạc cụ.",
};

export default function BaoHanhPage() {
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>Chính sách bảo hành</h1>
        <p className={styles.lead}>
          Khung thông tin bảo hành cho nhạc cụ và phụ kiện bán tại Bittersweet. Thời hạn
          và phạm vi cụ thể sẽ được cập nhật theo từng hãng và nhóm nhạc cụ trước khi mở
          bán.
        </p>
      </header>

      <section className={styles.block} aria-labelledby="thoi-han-bao-hanh">
        <h2 id="thoi-han-bao-hanh">Thời hạn bảo hành</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Nhạc cụ mới</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Nhạc cụ cũ / đã qua sử dụng</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Phụ kiện và vật tư hao mòn (dây, dùi trống, dăm kèn...)</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="pham-vi-bao-hanh">
        <h2 id="pham-vi-bao-hanh">Phạm vi bảo hành</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Các trường hợp được bảo hành</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Các trường hợp không thuộc bảo hành</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="quy-trinh-bao-hanh">
        <h2 id="quy-trinh-bao-hanh">Cách yêu cầu bảo hành</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Hình thức bảo hành (phiếu giấy / mã đơn / số seri)</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Địa điểm tiếp nhận bảo hành</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Thời gian xử lý dự kiến</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Chi phí vận chuyển bảo hành</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <p className={styles.legalNote}>
        Tham chiếu pháp lý: theo Điều 30 Luật Bảo vệ quyền lợi người tiêu dùng 2023
        (19/2023/QH15), khi bán hàng thật, tiệm phải công khai rõ điều kiện, phương thức,
        thời hạn bảo hành và cách tính lại thời hạn bảo hành khi đổi mới sản phẩm. Nội
        dung này không phải tư vấn pháp lý.
      </p>
    </>
  );
}
