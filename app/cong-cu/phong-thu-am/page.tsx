import type { Metadata } from "next";
import Link from "next/link";
import { Studio } from "./studio";
import styles from "../tool.module.css";

export const metadata: Metadata = {
  title: "Phòng thử âm: chơi phím, trống, đàn trên web",
  description:
    "Chơi thử phím đàn, bộ trống và đệm đàn bằng cách chạm, bấm chuột hoặc gõ bàn phím. Thu lại một đoạn và nghe lại.",
  alternates: { canonical: "/cong-cu/phong-thu-am" },
};

export default function StudioPage() {
  return (
    <>
      <h1 className={styles.title}>Phòng thử âm</h1>
      <p className={styles.lead}>
        Chưa có nhạc cụ vẫn chơi được. Chạm vào màn hình, hoặc gõ các chữ trên bàn
        phím máy tính.
      </p>
      <Studio />
      <section className={styles.help} aria-labelledby="that">
        <h2 id="that">Tiếng thật hay hơn nhiều</h2>
        <p>
          Tiếng ở đây do máy tạo để bạn làm quen cách chơi, không phải tiếng của món
          hàng nào trong tiệm. Muốn cầm thử đàn thật thì{" "}
          <Link href="/lien-he">ghé tiệm</Link>, hoặc trả lời 5 câu để{" "}
          <Link href="/nhac-cu-dau-tien">chọn món đầu tiên</Link>.
        </p>
      </section>
    </>
  );
}
