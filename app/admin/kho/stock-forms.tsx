"use client";

import { useActionState, useEffect, useRef } from "react";
import { restockAction, stocktakeAction } from "./actions";
import styles from "./kho.module.css";
import { INITIAL_STOCK_FORM_STATE } from "@/lib/stock";

type StockFormsProps = {
  variantId: string;
  stock: number;
  reserved: number;
};

export function StockForms({ variantId, stock, reserved }: StockFormsProps) {
  const [restockState, restockFormAction, restockPending] = useActionState(
    restockAction,
    INITIAL_STOCK_FORM_STATE,
  );
  const [stocktakeState, stocktakeFormAction, stocktakePending] =
    useActionState(stocktakeAction, INITIAL_STOCK_FORM_STATE);
  const restockFormRef = useRef<HTMLFormElement>(null);
  const stocktakeFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (restockState.status === "success") {
      restockFormRef.current?.reset();
    }
  }, [restockState]);

  useEffect(() => {
    if (stocktakeState.status === "success") {
      stocktakeFormRef.current?.reset();
    }
  }, [stocktakeState]);

  const restockErrors = restockState.fieldErrors ?? {};
  const stocktakeErrors = stocktakeState.fieldErrors ?? {};

  return (
    <div className={styles.forms}>
      <form
        ref={restockFormRef}
        action={restockFormAction}
        className={styles.form}
        noValidate
      >
        <h3 className={styles.formTitle}>Nhập hàng</h3>
        <p className={styles.formHint}>
          Cộng thêm vào tồn còn bán được. Tồn hiện tại: {stock}.
        </p>

        <input type="hidden" name="variantId" defaultValue={variantId} />

        {restockState.status === "error" && restockState.message ? (
          <p className={styles.formAlertError} role="alert">
            {restockState.message}
          </p>
        ) : null}
        {restockState.status === "success" && restockState.message ? (
          <p className={styles.formAlertSuccess} role="status">
            {restockState.message}
          </p>
        ) : null}

        <div className={styles.field}>
          <label htmlFor="restock-quantity" className={styles.label}>
            Số lượng nhập
          </label>
          <input
            id="restock-quantity"
            name="quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000000}
            step={1}
            className={styles.input}
            aria-invalid={restockErrors.quantity ? "true" : undefined}
            aria-describedby={
              restockErrors.quantity ? "restock-quantity-error" : undefined
            }
          />
          {restockErrors.quantity ? (
            <p id="restock-quantity-error" className={styles.fieldError}>
              {restockErrors.quantity}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="restock-note" className={styles.label}>
            Ghi chú (không bắt buộc)
          </label>
          <textarea
            id="restock-note"
            name="note"
            rows={2}
            className={styles.textarea}
            aria-invalid={restockErrors.note ? "true" : undefined}
            aria-describedby={
              restockErrors.note ? "restock-note-error" : undefined
            }
          />
          {restockErrors.note ? (
            <p id="restock-note-error" className={styles.fieldError}>
              {restockErrors.note}
            </p>
          ) : null}
        </div>

        {restockErrors.variantId ? (
          <p className={styles.fieldError}>{restockErrors.variantId}</p>
        ) : null}

        <button
          type="submit"
          className={styles.button}
          disabled={restockPending}
        >
          {restockPending ? "Đang lưu..." : "Nhập hàng"}
        </button>
      </form>

      <form
        ref={stocktakeFormRef}
        action={stocktakeFormAction}
        className={styles.form}
        noValidate
      >
        <h3 className={styles.formTitle}>Kiểm kho</h3>
        <p className={styles.formHint}>
          Đếm toàn bộ hàng thực tế trên kệ, gồm cả {reserved} món đang giữ cho
          đơn. Tồn còn bán được = số đếm − số đang giữ. Tồn hiện tại: {stock}.
        </p>

        <input type="hidden" name="variantId" defaultValue={variantId} />

        {stocktakeState.status === "error" && stocktakeState.message ? (
          <p className={styles.formAlertError} role="alert">
            {stocktakeState.message}
          </p>
        ) : null}
        {stocktakeState.status === "success" && stocktakeState.message ? (
          <p className={styles.formAlertSuccess} role="status">
            {stocktakeState.message}
          </p>
        ) : null}

        <div className={styles.field}>
          <label htmlFor="stocktake-counted" className={styles.label}>
            Số đếm thực tế trên kệ
          </label>
          <input
            id="stocktake-counted"
            name="counted"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            className={styles.input}
            aria-invalid={stocktakeErrors.counted ? "true" : undefined}
            aria-describedby={
              stocktakeErrors.counted ? "stocktake-counted-error" : undefined
            }
          />
          {stocktakeErrors.counted ? (
            <p id="stocktake-counted-error" className={styles.fieldError}>
              {stocktakeErrors.counted}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="stocktake-note" className={styles.label}>
            Lý do kiểm kho
          </label>
          <textarea
            id="stocktake-note"
            name="note"
            rows={2}
            className={styles.textarea}
            placeholder="Ví dụ: Kiểm cuối ngày, phát hiện thiếu hàng"
            aria-invalid={stocktakeErrors.note ? "true" : undefined}
            aria-describedby={
              stocktakeErrors.note ? "stocktake-note-error" : undefined
            }
          />
          {stocktakeErrors.note ? (
            <p id="stocktake-note-error" className={styles.fieldError}>
              {stocktakeErrors.note}
            </p>
          ) : null}
        </div>

        {stocktakeErrors.variantId ? (
          <p className={styles.fieldError}>{stocktakeErrors.variantId}</p>
        ) : null}

        <button
          type="submit"
          className={styles.button}
          disabled={stocktakePending}
        >
          {stocktakePending ? "Đang lưu..." : "Kiểm kho"}
        </button>
      </form>
    </div>
  );
}
