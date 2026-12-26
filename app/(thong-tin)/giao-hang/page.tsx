import type { Metadata } from "next";
import { formatVnd } from "@/lib/money";
import { FREE_SHIPPING_HCM_FROM, SHIPPING_FEES, SHOP } from "@/lib/shop";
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
          Cách giao hàng và nhận tại tiệm của Bittersweet. Biểu phí dưới đây là mức dự
          kiến, tiệm sẽ chốt lại với đơn vị vận chuyển trước khi mở bán.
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
            nhận nhạc cụ (địa chỉ tiệm: {SHOP.address}).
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
        <table className={styles.table}>
          <caption>Phí giao dự kiến theo cỡ hàng</caption>
          <thead>
            <tr>
              <th scope="col">Cỡ hàng</th>
              <th scope="col">TP. Hồ Chí Minh</th>
              <th scope="col">Tỉnh khác</th>
            </tr>
          </thead>
          <tbody>
            {SHIPPING_FEES.map((row) => (
              <tr key={row.size}>
                <th scope="row">
                  {row.size}
                  <span>{row.examples}</span>
                </th>
                <td className="price">{formatVnd(row.hcm)}</td>
                <td className="price">{formatVnd(row.other)}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">
                Cồng kềnh
                <span>Piano, bộ trống, contrabass</span>
              </th>
              <td colSpan={2}>Gọi tiệm báo giá, hoặc nhận tại tiệm</td>
            </tr>
          </tbody>
        </table>
        <ul className={styles.list}>
          <li>Nhận tại tiệm: miễn phí.</li>
          <li>Đơn nhiều món tính một lần phí, theo món có cỡ lớn nhất.</li>
          <li>
            Bình Dương và Bà Rịa – Vũng Tàu cũ tính theo mức tỉnh khác.
          </li>
          <li>
            Miễn phí giao trong TP. Hồ Chí Minh cho đơn từ {formatVnd(FREE_SHIPPING_HCM_FROM)},
            trừ hàng cồng kềnh.
          </li>
        </ul>
      </section>

      <section className={styles.block} aria-labelledby="thoi-gian-giao">
        <h2 id="thoi-gian-giao">Thời gian giao hàng dự kiến</h2>
        <p>Tính từ lúc đơn được xác nhận.</p>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>TP. Hồ Chí Minh</dt>
            <dd>{SHOP.deliveryDays.hcm} ngày</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Tỉnh khác</dt>
            <dd>{SHOP.deliveryDays.other} ngày</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Hàng cồng kềnh (piano, trống)</dt>
            <dd>
              Tiệm gọi điện hẹn ngày riêng.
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
              Bạn được mở hộp xem hàng trước khi trả tiền. Vui lòng xem ngoại hình và phụ
              kiện, không chơi thử lâu khi người giao đang chờ.
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Xử lý khi hàng hư hại do vận chuyển</dt>
            <dd>
              Báo tiệm trong {SHOP.damageReportHours} giờ sau khi nhận, kèm ảnh hoặc video.
              Tiệm đổi món khác hoặc hoàn tiền.
            </dd>
          </div>
        </dl>
        <p>
          Bạn nên quay video lúc mở hộp để dễ đối chiếu nếu hàng bị trầy xước hoặc hư hại
          trên đường giao.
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
