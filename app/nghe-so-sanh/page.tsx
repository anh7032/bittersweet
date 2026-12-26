import type { Metadata } from "next";
import Link from "next/link";
import page from "../dat-hang/checkout.module.css";
import { AbView } from "./ab-view";
import styles from "./compare.module.css";
import { loadComparisons, pickPair } from "@/lib/recordings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nghe so sánh",
  description:
    "Nghe hai nhạc cụ chơi cùng một bài, đổi qua lại ngay giữa câu nhạc.",
  alternates: { canonical: "/nghe-so-sanh" },
};

export default async function ComparePage({
  searchParams,
}: PageProps<"/nghe-so-sanh">) {
  const params = await searchParams;
  const comparisons = await loadComparisons();
  const picked = pickPair(comparisons, params.a, params.b);

  if (!picked) {
    return (
      <section className={`container ${page.section}`}>
        <h1 className={page.title}>Nghe so sánh</h1>
        <div className={page.notice}>
          <p>Tiệm chưa có hai bản thu cùng bài để so. Bạn quay lại sau nhé.</p>
          <Link href="/nhac-cu" className={page.primaryAction}>
            Xem nhạc cụ
          </Link>
        </div>
      </section>
    );
  }

  const { comparison, pair } = picked;
  return (
    <section className={`container ${page.section}`}>
      <h1 className={page.title}>Nghe so sánh</h1>
      <p className={styles.piece}>
        {comparison.category}: <strong>{comparison.piece}</strong>
      </p>

      <AbView key={`${pair[0].id}-${pair[1].id}`} pair={pair} />

      {comparison.recordings.length > 2 ? (
        <form
          key={`chon-${pair[0].id}-${pair[1].id}`}
          className={styles.choose}
          aria-label="Chọn hai món để so"
        >
          {(["a", "b"] as const).map((name, index) => (
            <div key={name} className={page.field}>
              <label htmlFor={`mon-${name}`}>Món {name.toUpperCase()}</label>
              <select
                id={`mon-${name}`}
                name={name}
                defaultValue={pair[index].id}
                className={page.input}
              >
                {comparison.recordings.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <button type="submit" className={styles.secondary}>
            Đổi hai món
          </button>
        </form>
      ) : null}

      {comparisons.length > 1 ? (
        <nav aria-labelledby="bai-khac" className={styles.others}>
          <h2 id="bai-khac" className={page.heading}>
            Bài khác
          </h2>
          <ul>
            {comparisons
              .filter((item) => item !== comparison)
              .map((item) => (
                <li key={item.recordings[0].id}>
                  <Link href={`/nghe-so-sanh?a=${item.recordings[0].id}`}>
                    {item.category}: {item.piece}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
      ) : null}
    </section>
  );
}
