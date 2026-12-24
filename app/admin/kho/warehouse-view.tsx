import Link from "next/link";
import { formatVietnamDateTime } from "@/lib/admin";
import {
  LOW_STOCK_THRESHOLD,
  STOCK_MOVE_REASON_LABELS,
  isLowStock,
  isOutOfStock,
  warehouseHref,
  type WarehouseFilters,
  type WarehouseResult,
  type WarehouseVariant,
} from "@/lib/stock";
import { StockForms } from "./stock-forms";
import styles from "./kho.module.css";

type WarehouseViewProps = {
  result: WarehouseResult;
  filters: WarehouseFilters;
};

function stockBadge(variant: WarehouseVariant): {
  text: string;
  className: string;
} | null {
  if (isOutOfStock(variant.stock)) {
    return { text: "Hết hàng", className: `${styles.badge} ${styles.badgeOut}` };
  }
  if (isLowStock(variant.stock)) {
    return { text: "Sắp hết", className: `${styles.badge} ${styles.badgeLow}` };
  }
  return null;
}

type PaginationProps = {
  label: string;
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
};

function Pagination({ label, page, totalPages, hrefFor }: PaginationProps) {
  const previousPage = Math.min(page - 1, totalPages);

  return (
    <nav className={styles.pagination} aria-label={label}>
      {page > 1 ? (
        <Link href={hrefFor(previousPage)} className={styles.pageLink} rel="prev">
          ← Trang trước
        </Link>
      ) : (
        <span className={styles.pageLinkDisabled}>← Trang trước</span>
      )}
      <span className={styles.pageStatus}>
        Trang {page} / {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className={styles.pageLink} rel="next">
          Trang sau →
        </Link>
      ) : (
        <span className={styles.pageLinkDisabled}>Trang sau →</span>
      )}
    </nav>
  );
}

export function WarehouseView({ result, filters }: WarehouseViewProps) {
  return (
    <div className={styles.warehouse}>
      <form role="search" method="get" action="/admin/kho" className={styles.searchForm}>
        <div className={styles.searchField}>
          <label htmlFor="kho-search" className={styles.label}>
            Tìm biến thể
          </label>
          <input
            id="kho-search"
            name="q"
            type="search"
            defaultValue={filters.q}
            placeholder="Tên sản phẩm, biến thể hoặc SKU"
            className={styles.input}
          />
        </div>
        <div className={styles.searchActions}>
          <button type="submit" className={styles.button}>
            Tìm
          </button>
          {filters.q ? (
            <Link
              href={warehouseHref(filters, { q: "", page: 1 })}
              className={styles.secondaryLink}
            >
              Xóa tìm kiếm
            </Link>
          ) : null}
        </div>
      </form>

      {!result.ok ? (
        <div
          className={`${styles.stateCard} ${styles.stateCardError}`}
          role="alert"
        >
          <p className={styles.stateTitle}>Chưa tải được dữ liệu kho</p>
          <p className={styles.stateText}>{result.error}</p>
        </div>
      ) : (
        <>
          <section className={styles.section} aria-labelledby="kho-low-heading">
            <div className={styles.sectionHeader}>
              <h2 id="kho-low-heading" className={styles.sectionTitle}>
                Cảnh báo sắp hết
              </h2>
              <p className={styles.muted}>
                {result.lowStockTotal > 0
                  ? `${result.lowStockTotal} biến thể có tồn còn bán được ≤ ${LOW_STOCK_THRESHOLD}`
                  : "Không có biến thể nào sắp hết."}
              </p>
            </div>

            {result.lowStock.length > 0 ? (
              <ul className={styles.alertList} aria-label="Biến thể sắp hết hàng">
                {result.lowStock.map((variant) => {
                  const badge = stockBadge(variant);
                  return (
                    <li key={variant.id}>
                      <Link
                        href={`${warehouseHref(filters, {
                          variantId: variant.id,
                          historyPage: 1,
                        })}#kho-selected-heading`}
                        className={styles.alertItem}
                      >
                        <span className={styles.variantName}>
                          {variant.productName} — {variant.name}
                        </span>
                        <span className={styles.sku}>SKU: {variant.sku}</span>
                        {badge ? (
                          <span className={badge.className}>{badge.text}</span>
                        ) : null}
                        <span className={styles.alertNumbers}>
                          Còn bán: {variant.stock} · Đang giữ: {variant.reserved}
                        </span>
                      </Link>
                    </li>
                  );
                })}
                {result.lowStockTotal > result.lowStock.length ? (
                  <li className={styles.muted}>
                    … và {result.lowStockTotal - result.lowStock.length} biến
                    thể khác sắp hết.
                  </li>
                ) : null}
              </ul>
            ) : null}
          </section>

          <section className={styles.section} aria-labelledby="kho-variants-heading">
            <div className={styles.sectionHeader}>
              <h2 id="kho-variants-heading" className={styles.sectionTitle}>
                Biến thể
              </h2>
              <p className={styles.muted}>
                {result.total === 0
                  ? filters.q
                    ? "Không tìm thấy biến thể nào khớp từ khóa."
                    : "Chưa có biến thể nào trong kho."
                  : `${result.total} biến thể${filters.q ? ` khớp "${filters.q}"` : ""}`}
              </p>
            </div>

            {result.variants.length === 0 ? (
              <div className={styles.stateCard}>
                <p className={styles.stateTitle}>
                  {result.total > 0
                    ? "Trang này không có biến thể"
                    : filters.q
                      ? "Không tìm thấy biến thể"
                      : "Kho chưa có biến thể"}
                </p>
                <p className={styles.stateText}>
                  {result.total > 0
                    ? "Quay lại trang đầu để xem danh sách biến thể."
                    : filters.q
                      ? "Thử từ khóa khác hoặc xóa tìm kiếm để xem tất cả biến thể."
                      : "Thêm sản phẩm và biến thể trước, sau đó quay lại đây để nhập hàng và kiểm kho."}
                </p>
                {result.total > 0 ? (
                  <Link
                    href={warehouseHref(filters, { page: 1 })}
                    className={styles.secondaryLink}
                  >
                    Về trang đầu
                  </Link>
                ) : null}
              </div>
            ) : (
              <ul className={styles.variantList} aria-label="Danh sách biến thể">
                {result.variants.map((variant) => {
                  const selected = filters.variantId === variant.id;
                  const badge = stockBadge(variant);
                  return (
                    <li
                      key={variant.id}
                      className={
                        selected
                          ? `${styles.variantRow} ${styles.variantRowSelected}`
                          : styles.variantRow
                      }
                    >
                      <div className={styles.variantInfo}>
                        <p className={styles.variantName}>
                          {variant.productName} — {variant.name}
                        </p>
                        <p className={styles.sku}>SKU: {variant.sku}</p>
                      </div>

                      <dl className={styles.variantNumbers}>
                        <div>
                          <dt>Còn bán</dt>
                          <dd>{variant.stock}</dd>
                        </div>
                        <div>
                          <dt>Đang giữ</dt>
                          <dd>{variant.reserved}</dd>
                        </div>
                      </dl>

                      <div className={styles.variantActions}>
                        {badge ? (
                          <span className={badge.className}>{badge.text}</span>
                        ) : null}
                        {!variant.isActive ? (
                          <span className={styles.badge}>Đang ẩn</span>
                        ) : null}
                        <Link
                          href={`${warehouseHref(filters, {
                            variantId: variant.id,
                            historyPage: 1,
                          })}#kho-selected-heading`}
                          className={styles.selectLink}
                          aria-current={selected ? "true" : undefined}
                        >
                          {selected ? "Đang chọn" : "Chọn"}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {result.totalPages > 1 ? (
              <Pagination
                label="Phân trang biến thể"
                page={filters.page}
                totalPages={result.totalPages}
                hrefFor={(page) => warehouseHref(filters, { page })}
              />
            ) : null}
          </section>

          {filters.variantId && !result.selectedVariant ? (
            <div className={styles.stateCard} role="alert">
              <p className={styles.stateTitle}>
                Không tìm thấy biến thể đã chọn
              </p>
              <p className={styles.stateText}>
                Biến thể có thể đã bị xóa hoặc đường dẫn không đúng.
              </p>
              <Link
                href={warehouseHref(filters, {
                  variantId: null,
                  historyPage: 1,
                })}
                className={styles.secondaryLink}
              >
                Bỏ chọn
              </Link>
            </div>
          ) : null}

          {result.selectedVariant ? (
            <>
              <section
                className={styles.section}
                aria-labelledby="kho-selected-heading"
              >
                <div className={styles.sectionHeader}>
                  <h2
                    id="kho-selected-heading"
                    className={styles.sectionTitle}
                  >
                    {result.selectedVariant.productName} —{" "}
                    {result.selectedVariant.name}
                  </h2>
                  <Link
                    href={warehouseHref(filters, {
                      variantId: null,
                      historyPage: 1,
                    })}
                    className={styles.secondaryLink}
                  >
                    Bỏ chọn
                  </Link>
                </div>

                <dl className={styles.selectedMeta}>
                  <div>
                    <dt>SKU</dt>
                    <dd>{result.selectedVariant.sku}</dd>
                  </div>
                  <div>
                    <dt>Còn bán được</dt>
                    <dd>{result.selectedVariant.stock}</dd>
                  </div>
                  <div>
                    <dt>Đang giữ cho đơn</dt>
                    <dd>{result.selectedVariant.reserved}</dd>
                  </div>
                </dl>

                <StockForms
                  key={result.selectedVariant.id}
                  variantId={result.selectedVariant.id}
                  stock={result.selectedVariant.stock}
                  reserved={result.selectedVariant.reserved}
                />
              </section>

              <section
                className={styles.section}
                aria-labelledby="kho-history-heading"
              >
                <div className={styles.sectionHeader}>
                  <h2 id="kho-history-heading" className={styles.sectionTitle}>
                    Lịch sử tồn
                  </h2>
                  <p className={styles.muted}>
                    {result.historyTotal > 0
                      ? `${result.historyTotal} lần thay đổi`
                      : "Chưa có thay đổi nào."}
                  </p>
                </div>

                {result.history.length === 0 ? (
                  <div className={styles.stateCard}>
                    <p className={styles.stateTitle}>Chưa có lịch sử tồn</p>
                    <p className={styles.stateText}>
                      Mỗi lần nhập hàng, kiểm kho hay tạo đơn sẽ hiện tại đây.
                    </p>
                  </div>
                ) : (
                  <ul
                    className={styles.historyList}
                    aria-label="Lịch sử tồn kho"
                  >
                    {result.history.map((move) => (
                      <li key={move.id} className={styles.historyRow}>
                        <div className={styles.historyTop}>
                          <span
                            className={
                              move.quantity > 0
                                ? `${styles.delta} ${styles.deltaUp}`
                                : `${styles.delta} ${styles.deltaDown}`
                            }
                          >
                            {move.quantity > 0
                              ? `+${move.quantity}`
                              : move.quantity}
                          </span>
                          <span className={styles.reasonBadge}>
                            {STOCK_MOVE_REASON_LABELS[move.reason]}
                          </span>
                          <time
                            dateTime={move.createdAt}
                            className={styles.historyTime}
                          >
                            {formatVietnamDateTime(move.createdAt)}
                          </time>
                        </div>
                        <p className={styles.historyNote}>
                          {move.note ?? "Không có ghi chú"}
                        </p>
                        <p className={styles.historyActor}>
                          Người làm: {move.actorName}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                {result.historyTotalPages > 1 ? (
                  <Pagination
                    label="Phân trang lịch sử tồn"
                    page={filters.historyPage}
                    totalPages={result.historyTotalPages}
                    hrefFor={(historyPage) =>
                      warehouseHref(filters, { historyPage })
                    }
                  />
                ) : null}
              </section>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
