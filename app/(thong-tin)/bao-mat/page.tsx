import type { Metadata } from "next";
import { SHOP } from "@/lib/shop";
import styles from "../info-page.module.css";

export const metadata: Metadata = {
  title: "Bảo mật dữ liệu",
  description: "Chính sách bảo mật dữ liệu cá nhân của Bittersweet, tiệm nhạc cụ.",
};

export default function BaoMatPage() {
  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>Chính sách bảo mật dữ liệu cá nhân</h1>
        <p className={styles.lead}>
          Nguyên tắc thu thập, sử dụng và bảo vệ dữ liệu cá nhân của Bittersweet trong
          quá trình xây dựng và vận hành website.
        </p>
      </header>

      <section className={styles.block} aria-labelledby="du-lieu-thu-thap">
        <h2 id="du-lieu-thu-thap">Dữ liệu dự kiến thu thập</h2>
        <p>
          Theo thiết kế hệ thống của Bittersweet, tiệm chỉ dự kiến thu thập các thông tin
          cần thiết để xử lý đơn hàng và hỗ trợ khách:
        </p>
        <ul className={styles.list}>
          <li>Họ tên người nhận</li>
          <li>Số điện thoại liên hệ</li>
          <li>Địa chỉ giao hàng</li>
          <li>Địa chỉ email (để gửi xác nhận đơn và hỗ trợ)</li>
          <li>Mô tả và ảnh tình trạng hàng khi bạn gửi yêu cầu đổi trả</li>
        </ul>
        <p>
          Các thông tin này không được ghi vào nhật ký hệ thống (log). Trong giai đoạn
          chạy thử, vui lòng không nhập dữ liệu cá nhân thật khi không cần thiết.
        </p>
      </section>

      <section className={styles.block} aria-labelledby="muc-dich-su-dung">
        <h2 id="muc-dich-su-dung">Mục đích sử dụng dữ liệu</h2>
        <ul className={styles.list}>
          <li>Tạo, xác nhận và xử lý đơn hàng, giao nhận nhạc cụ.</li>
          <li>Gửi thông báo trạng thái đơn hàng và hỗ trợ tra cứu đơn.</li>
          <li>Tiếp nhận yêu cầu đổi trả, bảo hành và giải quyết phản ánh.</li>
        </ul>
      </section>

      <section className={styles.block} aria-labelledby="chia-se-du-lieu">
        <h2 id="chia-se-du-lieu">Bên thứ ba liên quan khi vận hành thật</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Hạ tầng hosting và cơ sở dữ liệu</dt>
            <dd>
              Dự kiến dùng Vercel và Supabase (thông tin vùng máy chủ và điều khoản chuyển
              dữ liệu nếu có: <span className={styles.pending}>Đang cập nhật</span>).
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Cổng thanh toán</dt>
            <dd>
              Dự kiến dùng payOS (chỉ chuyển thông tin cần thiết cho giao dịch thanh toán).
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Dịch vụ gửi email giao dịch</dt>
            <dd>Dự kiến dùng Resend.</dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Đơn vị vận chuyển</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="luu-tru-bao-ve">
        <h2 id="luu-tru-bao-ve">Lưu trữ và biện pháp bảo vệ</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Thời gian lưu trữ dữ liệu</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Biện pháp kỹ thuật dự kiến</dt>
            <dd>
              Kết nối HTTPS, phân quyền từng dòng dữ liệu (Row Level Security), khóa bí
              mật chỉ lưu ở server.
            </dd>
          </div>
        </dl>
      </section>

      <section className={styles.block} aria-labelledby="quyen-chu-the">
        <h2 id="quyen-chu-the">Quyền của bạn đối với dữ liệu cá nhân</h2>
        <p>
          Theo Khoản 1 Điều 4 Luật Bảo vệ dữ liệu cá nhân 2025 (91/2025/QH15, có hiệu lực
          từ 01/01/2026) và Nghị định 356/2025/NĐ-CP, bạn có các quyền chính:
        </p>
        <ul className={styles.list}>
          <li>Được biết về hoạt động xử lý dữ liệu cá nhân của mình.</li>
          <li>Đồng ý hoặc không đồng ý, yêu cầu rút lại sự đồng ý.</li>
          <li>Xem, chỉnh sửa hoặc yêu cầu chỉnh sửa dữ liệu cá nhân.</li>
          <li>
            Yêu cầu cung cấp, xóa, hạn chế xử lý hoặc phản đối xử lý dữ liệu cá nhân.
          </li>
          <li>
            Khiếu nại, tố cáo, khởi kiện và yêu cầu bồi thường thiệt hại theo quy định
            pháp luật.
          </li>
          <li>
            Yêu cầu cơ quan có thẩm quyền hoặc bên liên quan thực hiện biện pháp bảo vệ dữ
            liệu cá nhân.
          </li>
        </ul>
      </section>

      <section className={styles.block} aria-labelledby="dau-moi-du-lieu">
        <h2 id="dau-moi-du-lieu">Đầu mối tiếp nhận yêu cầu về dữ liệu</h2>
        <dl className={styles.details}>
          <div className={styles.detailRow}>
            <dt>Đơn vị / cá nhân kiểm soát dữ liệu</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Email / điện thoại / địa chỉ tiếp nhận</dt>
            <dd>
              <a href={`mailto:${SHOP.email}`}>{SHOP.email}</a>, <a href={SHOP.phoneHref}>{SHOP.phone}</a>, {SHOP.address}
            </dd>
          </div>
          <div className={styles.detailRow}>
            <dt>Thời hạn xử lý yêu cầu</dt>
            <dd>
              <span className={styles.pending}>Đang cập nhật</span>
            </dd>
          </div>
        </dl>
      </section>

      <p className={styles.legalNote}>
        Ghi chú: nội dung này được chuẩn bị cho bản chạy thử dựa trên Luật Bảo vệ dữ liệu
        cá nhân 2025 (91/2025/QH15) và Nghị định 356/2025/NĐ-CP (thay thế Nghị định
        13/2023/NĐ-CP từ 01/01/2026). Tài liệu này không thay thế tư vấn pháp lý và cần
        được rà soát trước khi mở bán thật.
      </p>
    </>
  );
}
