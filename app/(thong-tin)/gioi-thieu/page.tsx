import type { Metadata } from "next";
import styles from "../info-page.module.css";

export const metadata: Metadata = {
  title: "Giới thiệu",
  description: "Giới thiệu về Bittersweet, tiệm nhạc cụ online và thông tin người bán.",
};

export default function GioiThieuPage() {
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>Giới thiệu Bittersweet</h1>
        <p className={styles.lead}>
          Bittersweet, tiệm nhạc cụ online dành cho người Việt mua nhạc cụ đầu tiên hoặc
          món tiếp theo. Buồn vui gì cũng thành nhạc.
        </p>
      </header>

      <section className={styles.block} aria-labelledby="bittersweet-la-gi">
        <h2 id="bittersweet-la-gi">Bittersweet là gì</h2>
        <p>
          Bittersweet bán đủ nhóm nhạc cụ: guitar &amp; ukulele, phím, trống &amp; gõ,
          violin &amp; dây kéo, kèn &amp; sáo, nhạc cụ dân tộc và phụ kiện. Mục tiêu của
          tiệm là giúp người mua ở xa vẫn nghe được tiếng, thấy ảnh chụp thật của món sẽ
          nhận và biết nhạc cụ đã được kiểm tra những gì trước khi giao.
        </p>
        <p>
          Tiệm hướng tới người mới chơi đang sợ mua nhầm, phụ huynh chọn cỡ nhạc cụ cho
          con, người đang chơi muốn lên đời và người tìm nhạc cụ dân tộc Việt Nam có thông
          tin rõ ràng.
        </p>
      </section>

      <section className={styles.block} aria-labelledby="diem-khac-biet">
        <h2 id="diem-khac-biet">Bốn điều Bittersweet hướng tới</h2>
        <ul className={styles.list}>
          <li>
            <strong>Nghe so sánh A/B:</strong> dự kiến thu cùng một đoạn nhạc trên nhiều
            nhạc cụ cùng loại để khách dễ so tiếng.
          </li>
          <li>
            <strong>Đúng món này:</strong> hàng cũ và hàng thủ công có ảnh chụp thật, số
            seri, cân nặng và tình trạng từng vết xước.
          </li>
          <li>
            <strong>Phiếu kiểm nhạc cụ:</strong> ghi kết quả kiểm tra theo từng loại nhạc
            cụ trước khi đóng gói giao đi.
          </li>
          <li>
            <strong>Góc nhạc cụ Việt:</strong> giới thiệu đàn tranh, đàn bầu, đàn nguyệt,
            sáo kèm thông tin người làm và cách bảo quản.
          </li>
        </ul>
      </section>

      <section className={styles.block} aria-labelledby="thong-tin-nguoi-ban">
        <h2 id="thong-tin-nguoi-ban">Thông tin người bán</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Tên đơn vị kinh doanh</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Người đại diện / Chủ tiệm</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Mã số thuế / Đăng ký kinh doanh</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Địa chỉ trụ sở / Cửa hàng</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Năm thành lập</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Thông báo website thương mại điện tử</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <p className={styles.legalNote}>
        Ghi chú: thông tin pháp lý người bán sẽ được công khai đầy đủ trước khi nhận tiền
        thật, đối chiếu theo Luật Thương mại điện tử 2025 (122/2025/QH15), Nghị định
        248/2026/NĐ-CP và Luật Bảo vệ quyền lợi người tiêu dùng 2023 (19/2023/QH15). Nội
        dung này không phải tư vấn pháp lý.
      </p>
    </>
  );
}
