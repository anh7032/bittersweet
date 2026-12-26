import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { NewestProducts } from "./newest-products";
import styles from "./page.module.css";
import { loadNewestProducts } from "@/lib/products";
import { SHOP } from "@/lib/shop";

export const dynamic = "force-dynamic";

const NEWEST_COUNT = 8;

// Ảnh cố định, nguồn và giấy phép ở docs/IMAGE_SOURCES.md. Khai báo sẵn kích thước để trang không nhảy khi tải.
const CATEGORIES = [
  { slug: "guitar-ukulele", name: "Guitar & Ukulele", width: 720, height: 1143 },
  { slug: "phim", name: "Phím", width: 960, height: 691 },
  { slug: "trong-go", name: "Trống & Gõ", width: 960, height: 638 },
  { slug: "violin-day-keo", name: "Violin & Dây kéo", width: 720, height: 1140 },
  { slug: "ken-sao", name: "Kèn & Sáo", width: 960, height: 594 },
  { slug: "phu-kien", name: "Phụ kiện", width: 960, height: 720 },
  { slug: "nhac-cu-dan-toc", name: "Nhạc cụ dân tộc", width: 720, height: 1076 },
] as const;

const mapHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SHOP.address)}`;

export default function Home() {
  return (
    <>
      <section className={styles.hero}>
        <div className={`container ${styles.intro}`}>
          <h1 className={styles.slogan}>Buồn vui gì cũng thành nhạc.</h1>
          <div className={styles.introSide}>
            <p>
              Tiệm nhạc cụ ở Gò Vấp: từ guitar, piano, trống, kèn đến đàn tỳ bà
              và miếng gảy.
            </p>
            <Link href="/nhac-cu" className={styles.primaryAction}>
              Xem tất cả nhạc cụ
            </Link>
            <Link
              href="/nhac-cu-dau-tien"
              prefetch={false}
              className={styles.introLink}
            >
              Mới chơi, chưa biết chọn gì?
            </Link>
          </div>
        </div>

        <nav aria-label="Danh mục nhạc cụ">
          <ul className={styles.wall}>
            {CATEGORIES.map((category) => (
              <li key={category.slug} className={styles[category.slug]}>
                <Link
                  href={`/nhac-cu/${category.slug}`}
                  prefetch={false}
                  className={styles.panel}
                >
                  <span className={styles.panelFrame}>
                    <Image
                      src={`/trang-chu/${category.slug}.webp`}
                      alt=""
                      width={category.width}
                      height={category.height}
                      unoptimized
                      loading="eager"
                      className={styles.panelImage}
                    />
                  </span>
                  <span className={styles.panelName}>{category.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      <section
        className={`container ${styles.section}`}
        aria-labelledby="hang-moi"
      >
        <h2 id="hang-moi" className={styles.title}>
          Hàng mới về
        </h2>
        <Suspense fallback={<NewestLoading />}>
          <Newest />
        </Suspense>
      </section>

      <section className={styles.visit} aria-labelledby="ghe-tiem">
        <div className={`container ${styles.visitInner}`}>
          <h2 id="ghe-tiem" className={styles.title}>
            Ghé tiệm thử đàn, thử trống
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
