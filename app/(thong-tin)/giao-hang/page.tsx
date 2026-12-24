import type { Metadata } from "next";
import styles from "../info-page.module.css";

export const metadata: Metadata = {
  title: "Giao hàng",
  description: "Thông tin chính sách giao hàng dự kiến của Bittersweet, tiệm nhạc cụ.",
};

export default function GiaoHangPage() {
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>Chính sách giao hàng</h1>
        <p className={styles.lead}>
          Khung thông tin giao hàng và nhận tại tiệm của Bittersweet. Biểu phí và thời
          gian cụ thể sẽ được công bố trước khi mở bán.
        </p>
      </header>

      <section className={styles.block} aria-labelledby="hinh-thuc-giao">
        <h2 id="hinh-thuc-giao">Hình thức giao hàng</h2>
        <ul className={styles.list}>
          <li>
            <strong>Giao tận nơi:</strong> qua đơn vị vận chuyển phù hợp với từng loại
            nhạc cụ (tên đơn vị vận chuyển: <span className={styles.pending}>Đang cập nhật</span>).
          </li>
          <li>
            <strong>Nhận tại tiệm:</strong> khách đến trực tiếp cửa hàng để kiểm tra và
            nhận nhạc cụ (địa chỉ tiệm: <span className={styles.pending}>Đang cập nhật</span>).
          </li>
        </ul>
      </section>

      <section className={styles.block} aria-labelledby="phi-giao-hang">
        <h2 id="phi-giao-hang">Phí giao hàng</h2>
        <p>
          Phí giao được tính trên server theo khu vực nhận hàng và kích thước gói hàng.
          Các nhạc cụ cồng kềnh như piano, trống có cách tính riêng. Tổng phí giao sẽ hiển
          thị rõ ràng trước khi khách xác nhận đặt đơn.
        </p>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Phạm vi giao hàng</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Bảng phí theo khu vực và kích thước</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Phí giao piano, trống (hàng cồng kềnh)</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="thoi-gian-giao">
        <h2 id="thoi-gian-giao">Thời gian giao hàng dự kiến</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Nội thành</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Ngoại thành / tỉnh khác</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Hàng cồng kềnh (piano, trống)</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="kiem-tra-khi-nhan">
        <h2 id="kiem-tra-khi-nhan">Đóng gói và kiểm tra khi nhận hàng</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Quy định đồng kiểm khi nhận hàng</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Xử lý khi hàng hư hại do vận chuyển</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
        <p>
          Khi mở bán, khách được khuyến nghị quay video quá trình mở hộp để có bằng chứng
          rõ ràng nếu phát sinh trầy xước hoặc hư hại trong lúc vận chuyển.
        </p>
      </section>

      <p className={styles.legalNote}>
        Ghi chú: theo Điều 37 Luật Bảo vệ quyền lợi người tiêu dùng 2023 (19/2023/QH15),
        trong giao dịch từ xa, bên bán phải cung cấp chính xác và đầy đủ thông tin về chi
        phí giao hàng, phương thức và thời hạn giao hàng trước khi khách xác nhận đặt.
      </p>
    </>
  );
}
