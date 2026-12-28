import type { Metadata } from "next";
import Link from "next/link";
import { Metronome } from "./metronome";
import styles from "../tool.module.css";

export const metadata: Metadata = {
  title: "Máy đếm nhịp",
  description:
    "Máy đếm nhịp chạy ngay trên web: 30–240 nhịp mỗi phút, nhịp 2, 3, 4, 6, chia đôi, chia ba, gõ tay để lấy tốc độ.",
  alternates: { canonical: "/cong-cu/dem-nhip" },
};

export default function MetronomePage() {
  return (
    <>
      <h1 className={styles.title}>Đếm nhịp</h1>
      <p className={styles.lead}>
        Chọn tốc độ rồi tập theo. Phách đầu mỗi nhịp có tiếng cao hơn.
      </p>
      <Metronome />
      <section className={styles.help} aria-labelledby="meo">
        <h2 id="meo">Tập với nhịp cho mau tiến bộ</h2>
        <ul>
          <li>Bắt đầu ở tốc độ chơi trọn đoạn mà không vấp, dù rất chậm.</li>
          <li>Chơi đúng ba lần liền rồi mới tăng 5 nhịp.</li>
          <li>Đoạn khó thì chia đôi phách để biết từng nốt rơi vào đâu.</li>
          <li>Muốn tập theo một bài hát, mở bài đó và gõ tay vào nút lấy tốc độ.</li>
        </ul>
        <p>
          Dây chưa đúng thì tập cũng khó nghe, <Link href="/cong-cu/len-day">lên dây</Link>{" "}
          trước đã.
        </p>
      </section>
    </>
  );
}
