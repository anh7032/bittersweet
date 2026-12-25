import Link from "next/link";
import styles from "./tim-kiem.module.css";
import { ProductCard } from "@/components/product-card";
import {
  searchHref,
  type Brand,
  type Category,
  type ProductPage,
  type ProductSearchParams,
  type SearchSort,
} from "@/lib/products";

const SORT_OPTIONS: { value: SearchSort; label: string }[] = [
  { value: "moi-nhat", label: "Mới nhất" },
  { value: "gia-tang", label: "Giá tăng dần" },
  { value: "gia-giam", label: "Giá giảm dần" },
];

export function SearchForm({
  params,
  categories,
  brands,
}: {
  params: ProductSearchParams;
  categories: Pick<Category, "name" | "slug">[];
  brands: Brand[];
}) {
  const hasFilters =
    params.q !== "" ||
    params.category !== null ||
    params.brand !== null ||
    params.priceMin !== null ||
    params.priceMax !== null ||
    params.inStock;

  return (
    <form
      method="get"
      action="/tim-kiem"
      role="search"
      aria-label="Tìm sản phẩm"
      className={styles.form}
    >
      <div className={styles.fields}>
        <div className={`${styles.field} ${styles.wide}`}>
          <label htmlFor="tim-kiem-q" className={styles.label}>
            Từ khóa
          </label>
          <input
            id="tim-kiem-q"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={params.q}
            placeholder="Ví dụ: đàn tranh, guitar, Yamaha"
            autoComplete="off"
            className={styles.input}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="tim-kiem-danh-muc" className={styles.label}>
            Danh mục
          </label>
          <select
            id="tim-kiem-danh-muc"
            name="danh-muc"
            defaultValue={params.category ?? ""}
            className={styles.input}
          >
            <option value="">Tất cả danh mục</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label htmlFor="tim-kiem-hang" className={styles.label}>
            Hãng
          </label>
          <select
            id="tim-kiem-hang"
            name="hang"
            defaultValue={params.brand ?? ""}
            className={styles.input}
          >
            <option value="">Tất cả hãng</option>
            {brands.map((brand) => (
              <option key={brand.slug} value={brand.slug}>
                {brand.name}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label htmlFor="tim-kiem-gia-tu" className={styles.label}>
            Giá từ (₫)
          </label>
          <input
            id="tim-kiem-gia-tu"
            name="gia-tu"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={params.priceMin ?? ""}
            className={styles.input}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="tim-kiem-gia-den" className={styles.label}>
            Giá đến (₫)
          </label>
          <input
            id="tim-kiem-gia-den"
            name="gia-den"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            defaultValue={params.priceMax ?? ""}
            className={styles.input}
          />
        </div>

        <div className={styles.field}>
          <label htmlFor="tim-kiem-sap-xep" className={styles.label}>
            Sắp xếp
          </label>
          <select
            id="tim-kiem-sap-xep"
            name="sap-xep"
            defaultValue={params.sort}
            className={styles.input}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className={`${styles.field} ${styles.checkFieldWrap}`}>
          <label htmlFor="tim-kiem-con-hang" className={styles.checkField}>
            <input
              id="tim-kiem-con-hang"
              name="con-hang"
              type="checkbox"
              value="1"
              defaultChecked={params.inStock}
              className={styles.checkbox}
            />
            <span>Chỉ còn hàng</span>
          </label>
        </div>

        <div className={`${styles.actions} ${styles.wide}`}>
          <button type="submit" className={styles.submit}>
            Tìm kiếm
          </button>
          {hasFilters ? (
            <Link href="/tim-kiem" className={styles.clearLink}>
              Xóa bộ lọc
            </Link>
          ) : null}
        </div>
      </div>
    </form>
  );
}

export function SearchEmpty() {
  return (
    <div className={styles.empty} role="status">
      <h2 className={styles.emptyTitle}>Không tìm thấy sản phẩm</h2>
      <p className={styles.muted}>
        Thử từ khóa ngắn hơn, bỏ bớt bộ lọc hoặc chọn khoảng giá rộng hơn nhé.
      </p>
      <Link href="/tim-kiem" className={styles.primaryAction}>
        Xóa bộ lọc
      </Link>
    </div>
  );
}

export function SearchResults({
  params,
  result,
}: {
  params: ProductSearchParams;
  result: ProductPage;
}) {
  if (result.total === 0) return <SearchEmpty />;

  const count = `${result.total} sản phẩm`;
  const heading = params.q ? `${count} cho “${params.q}”` : count;

  return (
    <>
      <h2 className={styles.count}>{heading}</h2>
      <ul className={styles.productGrid}>
        {result.items.map((product, index) => (
          <li key={product.slug}>
            <ProductCard product={product} priority={index < 4} />
          </li>
        ))}
      </ul>
      {result.totalPages > 1 ? (
        <nav aria-label="Phân trang" className={styles.pagination}>
          {result.page > 1 ? (
            <Link
              href={searchHref(params, { page: result.page - 1 })}
              rel="prev"
              className={styles.pageLink}
            >
              Trang trước
            </Link>
          ) : null}
          <span className={styles.pageStatus}>
            Trang {result.page} / {result.totalPages}
          </span>
          {result.page < result.totalPages ? (
            <Link
              href={searchHref(params, { page: result.page + 1 })}
              rel="next"
              className={styles.pageLink}
            >
              Trang sau
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

export function SearchLoading() {
  return (
    <div role="status">
      <p className={styles.count}>Đang tải sản phẩm…</p>
      <div className={styles.productGrid} aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className={styles.placeholder} />
        ))}
      </div>
    </div>
  );
}
