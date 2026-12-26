"use client";

import { useActionState, useState, useTransition } from "react";
import {
  createVariantAction,
  deleteVariantAction,
  setVariantActiveAction,
  updateVariantAction,
} from "../actions";
import styles from "../products.module.css";
import { submitWithoutReset } from "./submit-without-reset";
import { AddUnitForm, EditUnitForm } from "./unit-forms";
import adminStyles from "../../admin.module.css";
import { formatVnd } from "@/lib/money";
import { formatWeight } from "@/lib/units";
import {
  GENERIC_ACTION_ERROR_MESSAGE,
  VARIANT_HAS_ORDERS_DELETE_MESSAGE,
  type AdminVariantItem,
  type VariantFormState,
  type VariantFormValues,
} from "@/lib/admin-products";

const EMPTY_VARIANT: VariantFormValues = {
  name: "",
  sku: "",
  color: "",
  size: "",
  price: "",
  isActive: true,
};

function VariantFields({
  idPrefix,
  values,
  onChange,
  fieldErrors,
}: {
  idPrefix: string;
  values: VariantFormValues;
  onChange: <K extends keyof VariantFormValues>(
    key: K,
    val: VariantFormValues[K],
  ) => void;
  fieldErrors: Partial<Record<keyof VariantFormValues, string>>;
}) {
  return (
    <div className={styles.formGrid}>
      <div className={styles.field}>
        <label htmlFor={`${idPrefix}-name`} className={styles.label}>
          Tên biến thể *
        </label>
        <input
          id={`${idPrefix}-name`}
          name="name"
          type="text"
          required
          value={values.name}
          onChange={(e) => onChange("name", e.target.value)}
          aria-invalid={Boolean(fieldErrors.name)}
          className={styles.input}
        />
        {fieldErrors.name ? (
          <p className={styles.fieldError}>{fieldErrors.name}</p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor={`${idPrefix}-sku`} className={styles.label}>
          Mã SKU *
        </label>
        <input
          id={`${idPrefix}-sku`}
          name="sku"
          type="text"
          required
          value={values.sku}
          onChange={(e) => onChange("sku", e.target.value)}
          aria-invalid={Boolean(fieldErrors.sku)}
          className={styles.input}
        />
        {fieldErrors.sku ? (
          <p className={styles.fieldError}>{fieldErrors.sku}</p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor={`${idPrefix}-color`} className={styles.label}>
          Màu
        </label>
        <input
          id={`${idPrefix}-color`}
          name="color"
          type="text"
          value={values.color}
          onChange={(e) => onChange("color", e.target.value)}
          className={styles.input}
        />
        {fieldErrors.color ? (
          <p className={styles.fieldError}>{fieldErrors.color}</p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor={`${idPrefix}-size`} className={styles.label}>
          Cỡ
        </label>
        <input
          id={`${idPrefix}-size`}
          name="size"
          type="text"
          value={values.size}
          onChange={(e) => onChange("size", e.target.value)}
          className={styles.input}
        />
        {fieldErrors.size ? (
          <p className={styles.fieldError}>{fieldErrors.size}</p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor={`${idPrefix}-price`} className={styles.label}>
          Giá (đồng) *
        </label>
        <input
          id={`${idPrefix}-price`}
          name="price"
          type="text"
          inputMode="numeric"
          required
          value={values.price}
          onChange={(e) => onChange("price", e.target.value)}
          aria-invalid={Boolean(fieldErrors.price)}
          className={styles.input}
        />
        {fieldErrors.price ? (
          <p className={styles.fieldError}>{fieldErrors.price}</p>
        ) : null}
      </div>

      <div className={styles.field}>
        <span className={styles.label}>Hiển thị</span>
        <input
          type="hidden"
          name="isActive"
          value={values.isActive ? "on" : "off"}
        />
        <label className={styles.checkboxRow}>
          <input
            type="checkbox"
            checked={values.isActive}
            onChange={(e) => onChange("isActive", e.target.checked)}
          />
          <span>Đang mở bán biến thể này</span>
        </label>
      </div>
    </div>
  );
}

function AddVariantForm({
  productId,
  defaultPrice,
}: {
  productId: string;
  defaultPrice: number;
}) {
  const boundAction = createVariantAction.bind(null, productId);
  const [state, formAction, isPending] = useActionState<
    VariantFormState,
    FormData
  >(boundAction, { status: "idle", resetKey: 0 });

  const [values, setValues] = useState<VariantFormValues>({
    ...EMPTY_VARIANT,
    price: String(defaultPrice),
  });
  const [lastResetKey, setLastResetKey] = useState(0);

  if ((state.resetKey ?? 0) !== lastResetKey) {
    setLastResetKey(state.resetKey ?? 0);
    setValues({ ...EMPTY_VARIANT, price: String(defaultPrice) });
  }

  function updateField<K extends keyof VariantFormValues>(
    key: K,
    val: VariantFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: val }));
  }

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className={styles.variantCard}
      noValidate
    >
      <h3 className={styles.variantName}>Thêm biến thể mới</h3>
      <p className={styles.panelNote}>
        Biến thể mới luôn có tồn kho bằng 0. Nhập và kiểm kho được thực hiện ở
        phần Kho (T44).
      </p>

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

      <VariantFields
        idPrefix="new-variant"
        values={values}
        onChange={updateField}
        fieldErrors={state.fieldErrors ?? {}}
      />

      <div>
        <button
          type="submit"
          className={styles.secondaryButton}
          disabled={isPending}
        >
          {isPending ? "Đang thêm..." : "Thêm biến thể"}
        </button>
      </div>
    </form>
  );
}

function VariantRowCard({
  productId,
  variant,
}: {
  productId: string;
  variant: AdminVariantItem;
}) {
  const boundUpdate = updateVariantAction.bind(null, productId, variant.id);
  const [state, formAction, isPending] = useActionState<
    VariantFormState,
    FormData
  >(boundUpdate, { status: "idle" });
  const [values, setValues] = useState<VariantFormValues>({
    name: variant.name,
    sku: variant.sku,
    color: variant.color ?? "",
    size: variant.size ?? "",
    price: String(variant.price),
    isActive: variant.isActive,
  });
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);
  const [isMutating, startTransition] = useTransition();

  function updateField<K extends keyof VariantFormValues>(
    key: K,
    val: VariantFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: val }));
  }

  function handleToggleActive() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await setVariantActiveAction(
          productId,
          variant.id,
          !variant.isActive,
        );
        if (!result.ok) {
          setFeedback({ type: "error", message: result.error });
          return;
        }
        setValues((prev) => ({ ...prev, isActive: !variant.isActive }));
        setFeedback({
          type: "success",
          message: !variant.isActive
            ? "Đã bật lại biến thể."
            : "Đã ẩn biến thể.",
        });
      } catch {
        setFeedback({ type: "error", message: GENERIC_ACTION_ERROR_MESSAGE });
      }
    });
  }

  function handleDelete() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await deleteVariantAction(productId, variant.id);
        if (!result.ok) {
          setFeedback({ type: "error", message: result.error });
        }
      } catch {
        setFeedback({ type: "error", message: GENERIC_ACTION_ERROR_MESSAGE });
      }
    });
  }

  return (
    <article className={styles.variantCard}>
      <div className={styles.variantTop}>
        <div>
          <p className={styles.variantName}>{variant.name}</p>
          <p className={styles.variantSku}>SKU: {variant.sku}</p>
        </div>
        <span
          className={`${adminStyles.statusBadge} ${
            variant.isActive ? styles.badgePublished : styles.badgeArchived
          }`}
        >
          {variant.isActive ? "Đang bán" : "Đã ẩn"}
        </span>
      </div>

      <dl className={styles.variantMeta}>
        <div>
          <dt>Giá</dt>
          <dd className="price">{formatVnd(variant.price)}</dd>
        </div>
        <div>
          <dt>Màu / Cỡ</dt>
          <dd>
            {[variant.color, variant.size].filter(Boolean).join(" · ") || "—"}
          </dd>
        </div>
        <div>
          <dt>Tồn khả dụng (chỉ đọc)</dt>
          <dd>{variant.stock}</dd>
        </div>
        <div>
          <dt>Đang giữ (chỉ đọc)</dt>
          <dd>{variant.reserved}</dd>
        </div>
        {variant.unit ? (
          <div>
            <dt>Seri / Cân nặng</dt>
            <dd>
              {variant.unit.serial} ·{" "}
              {variant.unit.weightGrams
                ? formatWeight(variant.unit.weightGrams)
                : "chưa cân"}
            </dd>
          </div>
        ) : null}
      </dl>

      {feedback ? (
        <p
          className={`${styles.alert} ${
            feedback.type === "error" ? styles.alertError : styles.alertSuccess
          }`}
          role={feedback.type === "error" ? "alert" : "status"}
        >
          {feedback.message}
        </p>
      ) : null}

      <div className={styles.formButtons}>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={isMutating}
          onClick={handleToggleActive}
        >
          {variant.isActive ? "Ẩn biến thể" : "Hiện lại"}
        </button>

        {variant.hasOrders ? (
          <span className={styles.hint}>{VARIANT_HAS_ORDERS_DELETE_MESSAGE}</span>
        ) : (
          <button
            type="button"
            className={styles.dangerButton}
            disabled={isMutating}
            onClick={handleDelete}
          >
            Xóa biến thể
          </button>
        )}
      </div>

      {variant.unit ? (
        <EditUnitForm
          productId={productId}
          variantId={variant.id}
          unit={variant.unit}
        />
      ) : null}

      <details className={styles.editDetails}>
        <summary>Sửa biến thể</summary>
        <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className={styles.editBody}
      noValidate
    >
          {state.status === "error" && state.message ? (
            <p className={`${styles.alert} ${styles.alertError}`} role="alert">
              {state.message}
            </p>
          ) : null}
          {state.status === "success" && state.message ? (
            <p
              className={`${styles.alert} ${styles.alertSuccess}`}
              role="status"
            >
              {state.message}
            </p>
          ) : null}

          <VariantFields
            idPrefix={`edit-${variant.id}`}
            values={values}
            onChange={updateField}
            fieldErrors={state.fieldErrors ?? {}}
          />

          <div>
            <button
              type="submit"
              className={styles.secondaryButton}
              disabled={isPending}
            >
              {isPending ? "Đang lưu..." : "Lưu biến thể"}
            </button>
          </div>
        </form>
      </details>
    </article>
  );
}

export function VariantsManager({
  productId,
  defaultPrice,
  variants,
}: {
  productId: string;
  defaultPrice: number;
  variants: AdminVariantItem[];
}) {
  return (
    <section className={styles.panel} aria-labelledby="tieu-de-bien-the">
      <div>
        <h2 id="tieu-de-bien-the" className={styles.panelHeading}>
          Biến thể ({variants.length})
        </h2>
        <p className={styles.panelNote}>
          Số tồn khả dụng và đang giữ chỉ để xem tại đây; thay đổi tồn kho được
          quản lý ở phần Kho (T44).
        </p>
      </div>

      {variants.length === 0 ? (
        <p className={styles.panelNote}>
          Sản phẩm chưa có biến thể nào. Thêm biến thể bên dưới để chuẩn bị mở
          bán.
        </p>
      ) : (
        <ul className={styles.variantList}>
          {variants.map((variant) => (
            <li key={variant.id}>
              <VariantRowCard productId={productId} variant={variant} />
            </li>
          ))}
        </ul>
      )}

      <AddVariantForm productId={productId} defaultPrice={defaultPrice} />
      <AddUnitForm productId={productId} />
    </section>
  );
}
