import type { Metadata } from "next";
import Link from "next/link";
import form from "../dat-hang/checkout.module.css";
import styles from "./suggest.module.css";
import { ProductCard } from "@/components/product-card";
import { SHOP } from "@/lib/shop";
import {
  loadSuggestions,
  parseAnswers,
  QUESTIONS,
  type Suggestion,
} from "@/lib/suggest";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chọn nhạc cụ đầu tiên",
  description:
    "Trả lời 5 câu hỏi để được gợi ý nhạc cụ hợp sở thích, tuổi, chỗ tập và ngân sách.",
  alternates: { canonical: "/nhac-cu-dau-tien" },
};

export default async function FirstInstrumentPage({
  searchParams,
}: PageProps<"/nhac-cu-dau-tien">) {
  const params = await searchParams;
  const answers = parseAnswers(params);
  const suggestions = answers ? await loadSuggestions(answers) : null;

  return (
    <section className={`container ${form.section}`}>
      <h1 className={form.title}>Chọn nhạc cụ đầu tiên</h1>
      {suggestions ? (
        <Results suggestions={suggestions} />
      ) : (
        <p className={styles.intro}>
          Chưa biết nên bắt đầu từ món nào? Trả lời 5 câu, tiệm gợi ý những món
          đang còn hàng và không vượt số tiền bạn định chi.
        </p>
      )}

      {/* Form GET: câu trả lời nằm trên URL nên gửi link cho người khác được. */}
      <form
        key={JSON.stringify(params)}
        className={styles.form}
        aria-label="Năm câu hỏi chọn nhạc cụ"
      >
        {suggestions ? <h2 className={form.heading}>Đổi câu trả lời</h2> : null}
        {Object.entries(QUESTIONS).map(([name, { label, options }]) => (
          <fieldset key={name} className={form.group}>
            <legend className={styles.question}>{label}</legend>
            <div className={styles.options}>
              {Object.entries(options).map(([value, text]) => (
                <label key={value} className={form.choice}>
                  <input
                    type="radio"
                    name={name}
                    value={value}
                    required
                    defaultChecked={params[name] === value}
                  />
                  <span>{text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <button type="submit" className={`${form.primaryAction} ${styles.submit}`}>
          Xem gợi ý
        </button>
      </form>
    </section>
  );
}

function Results({ suggestions }: { suggestions: Suggestion[] }) {
  if (suggestions.length === 0) {
    return (
      <div className={form.notice}>
        <p>
          Tiệm chưa có món nào vừa số tiền này. Bạn thử nâng số tiền, hoặc gọi{" "}
          <a href={SHOP.phoneHref}>{SHOP.phone}</a> để tiệm tư vấn.
        </p>
      </div>
    );
  }

  return (
    <section aria-labelledby="goi-y">
      <h2 id="goi-y" className={styles.resultTitle}>
        {suggestions.length === 1
          ? "Món hợp với bạn"
          : `${suggestions.length} món hợp với bạn`}
      </h2>
      <ol className={styles.results}>
        {suggestions.map(({ kind, reasons, product }) => (
          <li key={kind} className={styles.result}>
            <ProductCard product={product} priority />
            <div>
              <h3 className={form.heading}>{kind}</h3>
              <ul className={styles.reasons}>
                {reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
      <p className={styles.intro}>
        Gợi ý theo luật có sẵn, không thay được việc cầm thử.{" "}
        <Link href="/lien-he" className={styles.link}>
          Ghé tiệm chơi thử
        </Link>{" "}
        trước khi mua là tốt nhất.
      </p>
    </section>
  );
}
