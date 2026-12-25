"use client";

import { useActionState, useState } from "react";
import styles from "../products.module.css";
import { submitWithoutReset } from "./submit-without-reset";
import {
  type BrandOption,
  type CategoryOption,
  type ProductFormState,
  type ProductFormValues,
  type ProductStatus,
} from "@/lib/admin-products";
import { SHIP_SIZES, type ShipSize } from "@/lib/shipping";

type ProductFormProps = {
  mode: "create" | "edit";
  initialValues: ProductFormValues;
  categories: CategoryOption[];
  brands: BrandOption[];
  action: (
    prevState: ProductFormState,
    formData: FormData,
  ) => Promise<ProductFormState>;
};

const INITIAL_STATE: ProductFormState = { status: "idle" };

export function ProductForm({
  mode,
  initialValues,
  categories,
  brands,
  action,
}: ProductFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);

  // Giữ dữ liệu người dùng đang gõ bằng state để không bao giờ mất khi lưu lỗi.
  const [values, setValues] = useState<ProductFormValues>(initialValues);

  function updateField<K extends keyof ProductFormValues>(
    key: K,
    value: ProductFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  const fieldErrors = state.fieldErrors ?? {};

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className={styles.panel}
      noValidate
    >
      <div>
        <h2 className={styles.panelHeading}>
          {mode === "create" ? "Thông tin sản phẩm mới" : "Thông tin sản phẩm"}
        </h2>
        <p className={styles.panelNote}>
          {mode === "create"
            ? "Tạo sản phẩm trước, sau đó tải ảnh và âm thanh ở trang sửa sản phẩm."
            : "Ảnh và âm thanh được quản lý ở mục riêng bên dưới."}
        </p>
      </div>

      {state.status === "error" && state.message ? (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {state.message}
        </p>
      ) : null}

      {state.status === "success" && state.message ? (
        <p className={`${styles.alert} ${styles.alertSuccess}`} role="status">
          {state.message}
        </p>
      ) : null}

      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label htmlFor="product-name" className={styles.label}>
            Tên sản phẩm *
          </label>
          <input
            id="product-name"
            name="name"
            type="text"
            required
            value={values.name}
            onChange={(e) => updateField("name", e.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "err-name" : undefined}
            className={styles.input}
          />
          {fieldErrors.name ? (
            <p id="err-name" className={styles.fieldError}>
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="product-slug" className={styles.label}>
            Đường dẫn (slug)
          </label>
          <input
            id="product-slug"
            name="slug"
            type="text"
            value={values.slug}
            onChange={(e) => updateField("slug", e.target.value)}
            aria-invalid={Boolean(fieldErrors.slug)}
            aria-describedby={fieldErrors.slug ? "err-slug" : "hint-slug"}
            className={styles.input}
          />
          <p id="hint-slug" className={styles.hint}>
            Để trống hệ thống sẽ tự tạo từ tên sản phẩm.
          </p>
          {fieldErrors.slug ? (
            <p id="err-slug" className={styles.fieldError}>
              {fieldErrors.slug}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="product-category" className={styles.label}>
            Danh mục *
          </label>
          <select
            id="product-category"
            name="categoryId"
            required
            value={values.categoryId}
            onChange={(e) => updateField("categoryId", e.target.value)}
            aria-invalid={Boolean(fieldErrors.categoryId)}
            aria-describedby={
              fieldErrors.categoryId ? "err-category" : undefined
            }
            className={styles.select}
          >
            <option value="">Chọn danh mục</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          {fieldErrors.categoryId ? (
            <p id="err-category" className={styles.fieldError}>
              {fieldErrors.categoryId}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="product-brand" className={styles.label}>
            Hãng
          </label>
          <select
            id="product-brand"
            name="brandId"
            value={values.brandId}
            onChange={(e) => updateField("brandId", e.target.value)}
            aria-invalid={Boolean(fieldErrors.brandId)}
            className={styles.select}
          >
            <option value="">Chưa chọn hãng</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
          {fieldErrors.brandId ? (
            <p className={styles.fieldError}>{fieldErrors.brandId}</p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="product-price" className={styles.label}>
            Giá (đồng) *
          </label>
          <input
            id="product-price"
            name="price"
            type="text"
            inputMode="numeric"
            required
            value={values.price}
            onChange={(e) => updateField("price", e.target.value)}
            aria-invalid={Boolean(fieldErrors.price)}
            aria-describedby={fieldErrors.price ? "err-price" : "hint-price"}
            className={styles.input}
          />
          <p id="hint-price" className={styles.hint}>
            Nhập số nguyên đồng không âm, không dấu chấm hay phẩy (ví dụ:
            2900000).
          </p>
          {fieldErrors.price ? (
            <p id="err-price" className={styles.fieldError}>
              {fieldErrors.price}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="product-ship-size" className={styles.label}>
            Cỡ giao hàng *
          </label>
          <select
            id="product-ship-size"
            name="shipSize"
            required
            value={values.shipSize}
            onChange={(e) =>
              updateField("shipSize", e.target.value as ShipSize | "")
            }
            aria-invalid={Boolean(fieldErrors.shipSize)}
            aria-describedby={
              fieldErrors.shipSize ? "err-ship-size" : "hint-ship-size"
            }
            className={styles.select}
          >
            <option value="">Chọn cỡ</option>
            {Object.entries(SHIP_SIZES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <p id="hint-ship-size" className={styles.hint}>
            Dùng để tính phí giao. Cồng kềnh thì tiệm báo phí riêng cho khách.
          </p>
          {fieldErrors.shipSize ? (
            <p id="err-ship-size" className={styles.fieldError}>
              {fieldErrors.shipSize}
            </p>
          ) : null}
        </div>

        {mode === "edit" ? (
          <div className={styles.field}>
            <label htmlFor="product-status" className={styles.label}>
              Trạng thái
            </label>
            <select
              id="product-status"
              name="status"
              value={values.status}
              onChange={(e) =>
                updateField("status", e.target.value as ProductStatus)
              }
              className={styles.select}
            >
              <option value="draft">Bản nháp</option>
              <option value="published">Đang bán</option>
              <option value="archived">Đã ẩn</option>
            </select>
          </div>
        ) : null}

        <div className={`${styles.field} ${styles.fieldFull}`}>
          <label htmlFor="product-description" className={styles.label}>
            Mô tả
          </label>
          <textarea
            id="product-description"
            name="description"
            value={values.description}
            onChange={(e) => updateField("description", e.target.value)}
            aria-invalid={Boolean(fieldErrors.description)}
            className={styles.textarea}
          />
          {fieldErrors.description ? (
            <p className={styles.fieldError}>{fieldErrors.description}</p>
          ) : null}
        </div>
      </div>

      <div className={styles.formButtons}>
        {mode === "create" ? (
          <>
            <button
              type="submit"
              name="intent"
              value="draft"
              className={styles.primaryButton}
              disabled={isPending}
            >
              {isPending ? "Đang lưu..." : "Lưu nháp"}
            </button>
            <button
              type="submit"
              name="intent"
              value="publish"
              className={styles.secondaryButton}
              disabled={isPending}
            >
              Đăng bán ngay
            </button>
          </>
        ) : (
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={isPending}
          >
            {isPending ? "Đang lưu..." : "Lưu thay đổi"}
          </button>
        )}
      </div>
    </form>
  );
}
