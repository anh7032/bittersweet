import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import product from "../../san-pham/[slug]/product.module.css";
import styles from "./sheet.module.css";
import { formatVietnamDateTime } from "@/lib/admin";
import { loadInspection } from "@/lib/inspection-service";
import { INSPECTION_KINDS } from "@/lib/inspections";
import { createServiceSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Phiếu kiểm nhạc cụ",
  robots: { index: false, follow: false },
};

export default async function InspectionPage({
  params,
}: PageProps<"/phieu-kiem/[ma]">) {
  const sheet = await loadInspection(
    createServiceSupabaseClient(),
    (await params).ma,
  );
  if (!sheet) notFound();

  return (
    <section className={`container ${styles.page}`}>
      <h1 className={product.title}>Phiếu kiểm nhạc cụ</h1>
      <p className={product.muted}>
        Tiệm kiểm món này trước khi giao. Phiếu ghi tình trạng lúc kiểm.
      </p>

      <dl className={product.specs}>
        <div>
          <dt>Món</dt>
          <dd>
            {sheet.productName}, {sheet.variantName}
          </dd>
        </div>
        {sheet.serial ? (
          <div>
            <dt>Số seri</dt>
            <dd>{sheet.serial}</dd>
          </div>
        ) : null}
        <div>
          <dt>Người kiểm</dt>
          <dd>{sheet.inspectorName}</dd>
        </div>
        <div>
          <dt>Lúc</dt>
          <dd>{formatVietnamDateTime(sheet.createdAt)}</dd>
        </div>
      </dl>

      <section className={product.block} aria-labelledby="ket-qua">
        <h2 id="ket-qua" className={product.heading}>
          Kết quả kiểm: {INSPECTION_KINDS[sheet.kind].toLowerCase()}
        </h2>
        <dl className={product.specs}>
          {sheet.results.map(({ label, value, attention }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{attention ? <strong>{value}</strong> : value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {sheet.note ? (
        <section className={product.block} aria-labelledby="ghi-chu">
          <h2 id="ghi-chu" className={product.heading}>
            Ghi chú của người kiểm
          </h2>
          <p className={product.description}>{sheet.note}</p>
        </section>
      ) : null}

      {sheet.photos.length > 0 ? (
        <section className={product.block} aria-labelledby="anh-kiem">
          <h2 id="anh-kiem" className={product.heading}>
            Ảnh lúc kiểm
          </h2>
          <ul className={styles.photos}>
            {sheet.photos.map((url, index) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer">
                  <Image
                    src={url}
                    alt={`${sheet.productName} lúc kiểm, ảnh ${index + 1}`}
                    width={800}
                    height={800}
                    unoptimized
                    loading="lazy"
                    className={styles.photo}
                  />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className={product.block}>
        Món nhận được khác với phiếu?{" "}
        <Link href="/lien-he" className={product.back}>
          Liên hệ tiệm
        </Link>
      </p>
    </section>
  );
}
