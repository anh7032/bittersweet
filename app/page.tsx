import Link from "next/link";
import { Suspense } from "react";
import { Families } from "./_home/families";
import { InspectionSheet } from "./_home/inspection";
import { Stage } from "./_home/stage";
import { NewestProducts } from "./newest-products";
import styles from "./page.module.css";
import { formatVnd } from "@/lib/money";
import { loadNewestProducts } from "@/lib/products";
import {
  DEMO_ORDERS,
  FREE_SHIPPING_HCM_FROM,
  SHIPPING_FEES,
  SHOP,
} from "@/lib/shop";
import { QUESTIONS } from "@/lib/suggest";

export const dynamic = "force-dynamic";

const NEWEST_COUNT = 8;

const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SHOP.address)}`;

const JOURNEY = [
  { when: "Hôm nay", what: "Bạn đặt hàng", detail: "Không cần tài khoản. Trả tiền mặt khi nhận." },
  { when: "1–2 ngày", what: "Hàng tới TP.HCM", detail: "Tỉnh, thành khác 3–5 ngày." },
  { when: "Lúc nhận", what: "Mở hộp xem trước", detail: "Ưng rồi mới trả tiền." },
  { when: "7 ngày", what: "Đổi trả", detail: "Hàng lỗi hoặc giao sai thì tiệm chịu phí gửi." },
  { when: "12 tháng", what: "Bảo hành hàng mới", detail: "Hàng cũ bảo hành 3 tháng." },
] as const;

const FAQ = [
  {
    question: "Web đã bán thật chưa?",
    answer: DEMO_ORDERS
      ? "Chưa. Web đang chạy thử, mọi món đều ghi “Hàng mẫu”. Bạn đặt thử được, tiệm không giao hàng và không thu tiền."
      : "Rồi. Món nào còn ghi “Hàng mẫu” thì chưa bán.",
  },
  {
    question: "Phí giao hàng bao nhiêu?",
    answer: `Trong TP.HCM từ ${formatVnd(SHIPPING_FEES[0].hcm)}, tỉnh khác từ ${formatVnd(SHIPPING_FEES[0].other)}, tính theo món lớn nhất trong đơn. Đơn từ ${formatVnd(FREE_SHIPPING_HCM_FROM)} được miễn phí giao trong TP.HCM. Piano, bộ trống và hàng cồng kềnh thì tiệm gọi báo phí trước.`,
    href: "/giao-hang",
    link: "Xem bảng phí giao",
  },
  {
    question: "Mua kèn, sáo có đổi trả được không?",
    answer:
      "Được khi hàng lỗi, giao sai, hoặc còn nguyên tem niêm phong. Kèn, sáo đặt lên miệng nên đã bóc tem thì tiệm không nhận lại vì lý do đổi ý.",
    href: "/doi-tra",
    link: "Xem điều kiện đổi trả",
  },
  {
    question: "Tôi chưa biết chơi gì thì nên bắt đầu từ đâu?",
    answer:
      "Trả lời 5 câu về sở thích, tuổi, chỗ tập và số tiền định chi. Web gợi ý những món còn hàng và không vượt số tiền đó.",
    href: "/nhac-cu-dau-tien",
    link: "Trả lời 5 câu",
  },
  {
    question: "Tới tiệm chơi thử được không?",
    answer: `Được. Tiệm ở ${SHOP.address}, mở cửa ${SHOP.hours}. Gọi ${SHOP.phone} trước để tiệm chuẩn bị món bạn muốn thử.`,
  },
] as const;

export default function Home() {
  return (
    <>
      <Stage />
      <Families />

      <section className={`container ${styles.section}`} aria-labelledby="hang-moi">
        <div className={styles.sectionHead}>
          <h2 id="hang-moi" className={styles.title}>
            Hàng mới về
          </h2>
          <Link href="/nhac-cu" prefetch={false} className={styles.textLink}>
            Xem tất cả
          </Link>
        </div>
        <Suspense fallback={<NewestLoading />}>
          <Newest />
        </Suspense>
      </section>

      <section className={styles.start} aria-labelledby="bat-dau">
        <div className={`container ${styles.startInner}`}>
          <div>
            <h2 id="bat-dau" className={styles.bigTitle}>
              Bạn thích chơi kiểu nào?
            </h2>
            <p className={styles.startLead}>
              Chọn một câu, trả lời thêm bốn câu nữa là có gợi ý.
            </p>
          </div>
          <ul className={styles.choices}>
            {Object.entries(QUESTIONS.thich.options).map(([value, label]) => (
              <li key={value}>
                <Link
                  href={`/nhac-cu-dau-tien?thich=${value}`}
                  prefetch={false}
                  className={styles.choice}
                >
                  {label}
                  <Arrow />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.check} aria-labelledby="kiem">
        <div className={`container ${styles.checkInner}`}>
          <div className={styles.checkCopy}>
            <h2 id="kiem" className={styles.bigTitle}>
              Kiểm xong mới rời tiệm.
            </h2>
            <p>
              Mỗi loại nhạc cụ có một bài kiểm riêng: đàn đo độ cao dây, piano thử
              đủ phím, trống xem mặt và khung, kèn sáo thử hơi.
            </p>
            <p>
              Kết quả nằm trên phiếu dán ở hộp. Bạn quét mã QR là xem lại được.
            </p>
          </div>
          <InspectionSheet />
        </div>
      </section>

      <section className={styles.journey} aria-labelledby="sau-khi-dat">
        <div className="container">
          <h2 id="sau-khi-dat" className={styles.bigTitle}>
            Sau khi bạn bấm đặt hàng
          </h2>
          <ol className={styles.steps}>
            {JOURNEY.map((step) => (
              <li key={step.when} className={styles.step}>
                <p className={styles.when}>{step.when}</p>
                <h3 className={styles.what}>{step.what}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`container ${styles.faq}`} aria-labelledby="hoi-dap">
        <h2 id="hoi-dap" className={styles.bigTitle}>
          Khách hay hỏi
        </h2>
        <div>
          {FAQ.map((item) => (
            <details key={item.question} className={styles.question}>
              <summary>
                {item.question}
                <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
                  <path d="M10 3v14M3 10h14" />
                </svg>
              </summary>
              <p>{item.answer}</p>
              {"href" in item ? (
                <Link href={item.href} prefetch={false} className={styles.textLink}>
                  {item.link}
                </Link>
              ) : null}
            </details>
          ))}
        </div>
      </section>

      <section className={styles.visit} aria-labelledby="ghe-tiem">
        <div className={`container ${styles.visitInner}`}>
          <h2 id="ghe-tiem" className={styles.visitTitle}>
            Ghé tiệm chơi thử.
          </h2>
          <dl className={styles.details}>
            <div>
              <dt>Địa chỉ</dt>
              <dd>
                {SHOP.address}
                <a
                  href={mapHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.textLink}
                >
                  Mở bản đồ
                </a>
              </dd>
            </div>
            <div>
              <dt>Giờ mở cửa</dt>
              <dd>{SHOP.hours}</dd>
            </div>
            <div>
              <dt>Điện thoại</dt>
              <dd>
                <a href={SHOP.phoneHref} className={styles.textLink}>
                  {SHOP.phone}
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

async function Newest() {
  // Lỗi đọc hàng mới không được làm mất cả trang chủ.
  const products = await loadNewestProducts(NEWEST_COUNT).catch(
    (error: unknown) => {
      console.error(error);
      return null;
    },
  );
  return <NewestProducts products={products} />;
}

function NewestLoading() {
  return (
    <div role="status">
      <p className={styles.note}>Đang tải hàng mới…</p>
      <div className={styles.products} aria-hidden="true">
        {Array.from({ length: NEWEST_COUNT }, (_, index) => (
          <div key={index} className={styles.placeholder} />
        ))}
      </div>
    </div>
  );
}
