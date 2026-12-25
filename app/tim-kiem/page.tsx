import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "./tim-kiem.module.css";
import { SearchForm, SearchLoading, SearchResults } from "./search-ui";
import {
  loadBrands,
  loadCategories,
  loadSearchProducts,
  parseSearchParams,
  searchHref,
  type ProductSearchParams,
} from "@/lib/products";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tìm kiếm",
  description:
    "Tìm nhạc cụ theo tên, hãng, danh mục, khoảng giá và tình trạng còn hàng tại Bittersweet.",
};

type SearchPageProps = PageProps<"/tim-kiem">;

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = parseSearchParams(await searchParams);
  const [categories, brands] = await Promise.all([loadCategories(), loadBrands()]);
  const formKey = searchHref(params);

  return (
    <section className={`container ${styles.section}`}>
      <h1 className={styles.title}>Tìm kiếm</h1>
      <p className={styles.intro}>
        Gõ không dấu cũng ra: “dan tranh”, “DAN TRANH” hay “đàn tranh” đều
        tìm được đàn tranh.
      </p>
      <SearchForm
        key={`form-${formKey}`}
        params={params}
        categories={categories}
        brands={brands}
      />
      <Suspense key={`results-${formKey}`} fallback={<SearchLoading />}>
        <SearchResultsLoader params={params} />
      </Suspense>
    </section>
  );
}

async function SearchResultsLoader({
  params,
}: {
  params: ProductSearchParams;
}) {
  const result = await loadSearchProducts(params);
  return <SearchResults params={params} result={result} />;
}
