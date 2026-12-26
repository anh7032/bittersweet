"use client";

import { useActionState, type ReactNode } from "react";
import { createUnitAction, updateUnitAction } from "../actions";
import styles from "../products.module.css";
import { submitWithoutReset } from "./submit-without-reset";
import type { UnitFormState } from "@/lib/admin-units";
import type { Unit } from "@/lib/units";

function UnitForm({
  idPrefix,
  state,
  action,
  pending,
  unit,
  submitLabel,
  className,
  children,
}: {
  idPrefix: string;
  state: UnitFormState;
  action: (formData: FormData) => void;
  pending: boolean;
  unit?: Unit;
  submitLabel: string;
  className: string;
  children?: ReactNode;
}) {
  const errors = state.fieldErrors ?? {};
  const field = (
    name: "serial" | "price" | "weight",
    label: string,
    hint: string,
    defaultValue: string,
  ) => (
    <div className={styles.field}>
      <label htmlFor={`${idPrefix}-${name}`} className={styles.label}>
        {label}
      </label>
      <input
        id={`${idPrefix}-${name}`}
        name={name}
        type="text"
        inputMode={
          name === "price" ? "numeric" : name === "weight" ? "decimal" : "text"
        }
        defaultValue={defaultValue}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={`${idPrefix}-${name}-note`}
        className={styles.input}
      />
      <p
        id={`${idPrefix}-${name}-note`}
        className={errors[name] ? styles.fieldError : styles.hint}
      >
        {errors[name] ?? hint}
      </p>
    </div>
  );

  return (
    <form
      action={action}
      onSubmit={submitWithoutReset(action)}
      className={className}
      noValidate
    >
      {children}
      {state.message ? (
        <p
          className={`${styles.alert} ${
            state.status === "error" ? styles.alertError : styles.alertSuccess
          }`}
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      ) : null}

      {/* Thêm xong thì đổi key để xóa trắng; lỗi thì giữ nguyên chữ đã gõ. */}
      <div key={state.resetKey ?? 0} className={styles.formGrid}>
        {field(
          "serial",
          "Số seri *",
          "Ghi đúng số trên đàn. Món thủ công không có seri thì tự đặt mã.",
          unit?.serial ?? "",
        )}
        {unit
          ? null
          : field("price", "Giá (đồng) *", "Giá riêng của món này.", "")}
        {field(
          "weight",
          "Cân nặng (kg)",
          "Ví dụ 3,6. Chưa cân thì để trống.",
          unit?.weightGrams
            ? String(unit.weightGrams / 1000).replace(".", ",")
            : "",
        )}
        <div className={`${styles.field} ${styles.fieldFull}`}>
          <label htmlFor={`${idPrefix}-condition`} className={styles.label}>
            Tình trạng, vết xước *
          </label>
          <textarea
            id={`${idPrefix}-condition`}
            name="condition"
            maxLength={2000}
            defaultValue={unit?.condition ?? ""}
            aria-invalid={Boolean(errors.condition)}
            aria-describedby={`${idPrefix}-condition-note`}
            className={styles.textarea}
          />
          <p
            id={`${idPrefix}-condition-note`}
            className={errors.condition ? styles.fieldError : styles.hint}
          >
            {errors.condition ??
              "Khách đọc đúng phần này. Ghi vết xước ở đâu, dài bao nhiêu, đã thay gì."}
          </p>
        </div>
      </div>

      <div>
        <button
          type="submit"
          className={styles.secondaryButton}
          disabled={pending}
        >
          {pending ? "Đang lưu..." : submitLabel}
        </button>
      </div>
    </form>
  );
}

export function AddUnitForm({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState<UnitFormState, FormData>(
    createUnitAction.bind(null, productId),
    { status: "idle" },
  );

  return (
    <UnitForm
      idPrefix="new-unit"
      state={state}
      action={action}
      pending={pending}
      submitLabel="Thêm món"
      className={styles.variantCard}
    >
      <h3 className={styles.variantName}>Thêm món theo số seri</h3>
      <p className={styles.panelNote}>
        Dành cho hàng cũ, hàng thủ công: mỗi món có trang riêng và chỉ bán được
        một lần. Thêm xong là món được nhập kho 1 cái và mở bán ngay nếu sản
        phẩm đang bán.
      </p>
    </UnitForm>
  );
}

export function EditUnitForm({
  productId,
  variantId,
  unit,
}: {
  productId: string;
  variantId: string;
  unit: Unit;
}) {
  const [state, action, pending] = useActionState<UnitFormState, FormData>(
    updateUnitAction.bind(null, productId, variantId),
    { status: "idle" },
  );

  return (
    <details className={styles.editDetails}>
      <summary>Sửa seri, cân nặng, tình trạng</summary>
      <UnitForm
        idPrefix={`unit-${variantId}`}
        state={state}
        action={action}
        pending={pending}
        unit={unit}
        submitLabel="Lưu thông tin món"
        className={styles.editBody}
      />
    </details>
  );
}
