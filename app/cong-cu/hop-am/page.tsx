import type { Metadata } from "next";
import Link from "next/link";
import { ChordBook } from "./chord-book";
import styles from "../tool.module.css";

export const metadata: Metadata = {
  title: "Bảng hợp âm guitar và ukulele",
  description:
    "Thế bấm hợp âm trưởng, thứ, bảy cho guitar và ukulele. Bấm để nghe, có bản cho người thuận tay trái.",
  alternates: { canonical: "/cong-cu/hop-am" },
};

export default function ChordsPage() {
  return (
    <>
      <h1 className={styles.title}>Hợp âm</h1>
      <p className={styles.lead}>
        Chọn một hợp âm để xem thế bấm và nghe thử.
      </p>
      <ChordBook />
      <section className={styles.help} aria-labelledby="meo">
        <h2 id="meo">Mới tập thì bắt đầu từ đâu</h2>
        <ul>
          <li>Guitar: Mi thứ, La thứ, Đô, Sol, Rê. Năm thế này đệm được rất nhiều bài.</li>
          <li>Ukulele: Đô, La thứ, Fa, Sol bảy.</li>
          <li>Bấm sát phím sắt phía thân đàn, tiếng sẽ bớt rè mà đỡ đau tay.</li>
          <li>Gảy từng dây một để tìm dây nào chưa kêu.</li>
        </ul>
        <p>
          Bấm đúng mà nghe vẫn sai thì <Link href="/cong-cu/len-day">lên dây lại</Link>.
        </p>
      </section>
    </>
  );
}
