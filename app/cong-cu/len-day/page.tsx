import type { Metadata } from "next";
import Link from "next/link";
import { Tuner } from "./tuner";
import styles from "../tool.module.css";

export const metadata: Metadata = {
  title: "Lên dây đàn bằng micro",
  description:
    "Lên dây guitar, ukulele, bass, violin ngay trên web bằng micro điện thoại. Tiếng không rời khỏi máy bạn.",
  alternates: { canonical: "/cong-cu/len-day" },
};

export default function TunerPage() {
  return (
    <>
      <h1 className={styles.title}>Lên dây</h1>
      <p className={styles.lead}>
        Bật micro, gảy một dây rồi chỉnh theo kim. Không có micro thì bấm vào tên
        dây để nghe nốt mẫu.
      </p>
      <Tuner />
      <section className={styles.help} aria-labelledby="meo">
        <h2 id="meo">Để kim đứng yên hơn</h2>
        <ul>
          <li>Gảy từng dây một, chặn các dây còn lại bằng lòng bàn tay.</li>
          <li>Để điện thoại cách đàn khoảng một gang tay, tắt quạt và nhạc nền.</li>
          <li>Dây đang cao thì nới xuống thấp hẳn rồi căng lên lại, dây giữ lâu hơn.</li>
          <li>
            Dây mới thay sẽ tuột trong vài ngày đầu, lên lại vài lần là bình thường.
          </li>
          <li>
            Đàn tranh, đàn nguyệt và các đàn lên dây theo bài: chọn “Nốt bất kỳ”.
          </li>
        </ul>
        <p>
          Dây đã rỉ hoặc lên mãi không đúng thì nên{" "}
          <Link href="/nhac-cu/phu-kien">thay bộ dây mới</Link>.
        </p>
      </section>
    </>
  );
}
