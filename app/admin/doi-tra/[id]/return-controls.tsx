"use client";

import {
  startTransition,
  useActionState,
  type FormEvent,
} from "react";
import { formatVnd } from "@/lib/money";
import {
  INITIAL_RETURN_ACTION_STATE,
  REFUND_METHOD_LABELS,
  REFUND_METHOD_VALUES,
  RETURN_MAX_NOTE_LENGTH,
  type ReturnActionState,
  type ReturnStatus,
} from "@/lib/returns";
import {
  receiveReturnAction,
  refundReturnAction,
  reviewReturnAction,
} from "../actions";
import styles from "../returns.module.css";

type ReturnControlItem = {
  id: string;
  productName: string;
  variantName: string;
  quantity: number;
};

type ReturnControlsProps = {
  returnId: string;
  status: ReturnStatus;
  items: ReturnControlItem[];
  maxRefundable: number;
};

function submitWithAction(
  event: FormEvent<HTMLFormElement>,
  pending: boolean,
  dispatch: (payload: FormData) => void,
) {
  event.preventDefault();
  if (pending) return;
  const submitter = (event.nativeEvent as SubmitEvent).submitter;
  const formData = submitter
    ? new FormData(event.currentTarget, submitter)
    : new FormData(event.currentTarget);
  startTransition(() => dispatch(formData));
}

function ReviewForm({ returnId }: { returnId: string }) {
  const [state, dispatch, pending] = useActionState<
    ReturnActionState,
    FormData
  >(reviewReturnAction.bind(null, returnId), INITIAL_RETURN_ACTION_STATE);
  const noteError = state.fieldErrors?.note;
  const decisionError = state.fieldErrors?.decision;
  const generalError =
    state.status === "error" &&
    state.message &&
    !noteError &&
    !decisionError
      ? state.message
      : null;

  return (
    <section className={styles.panel} aria-labelledby="return-review-heading">
      <h2 id="return-review-heading" className={styles.panelTitle}>
        Duyệt yêu cầu đổi trả
      </h2>
      <p className={styles.panelHint}>
        Duyệt để khách mang hàng tới tiệm, hoặc từ chối kèm lý do. Từ chối bắt
        buộc ghi lý do.
      </p>
      <form
        noValidate
        className={styles.field}
        onSubmit={(event) => submitWithAction(event, pending, dispatch)}
      >
        {generalError ? (
          <p role="alert" className={styles.formAlertError}>
            {generalError}
          </p>
        ) : null}
        {state.status === "success" && state.message ? (
          <p role="status" className={styles.formAlertSuccess}>
            {state.message}
          </p>
        ) : null}
        {decisionError ? (
          <p role="alert" className={styles.fieldError}>
            {decisionError}
          </p>
        ) : null}
        <div className={styles.field}>
          <label htmlFor="return-review-note" className={styles.label}>
            Lý do từ chối / ghi chú duyệt
          </label>
          <textarea
            id="return-review-note"
            name="note"
            rows={3}
            maxLength={RETURN_MAX_NOTE_LENGTH}
            className={styles.textarea}
            aria-invalid={noteError ? true : undefined}
            aria-describedby={
              noteError ? "return-review-note-error" : "return-review-note-hint"
            }
            placeholder="Bắt buộc khi từ chối, không bắt buộc khi duyệt"
          />
          {noteError ? (
            <p id="return-review-note-error" className={styles.fieldError}>
              {noteError}
            </p>
          ) : (
            <p id="return-review-note-hint" className={styles.hint}>
              Tối đa {RETURN_MAX_NOTE_LENGTH} ký tự.
            </p>
          )}
        </div>
        <div className={styles.buttonRow}>
          <button
            type="submit"
            name="decision"
            value="da_duyet"
            className={styles.primaryButton}
            disabled={pending}
          >
            {pending ? "Đang lưu…" : "Duyệt yêu cầu"}
          </button>
          <button
            type="submit"
            name="decision"
            value="tu_choi"
            className={styles.dangerButton}
            disabled={pending}
          >
            {pending ? "Đang lưu…" : "Từ chối"}
          </button>
        </div>
      </form>
    </section>
  );
}

function ReceiveForm({
  returnId,
  items,
}: {
  returnId: string;
  items: ReturnControlItem[];
}) {
  const [state, dispatch, pending] = useActionState<
    ReturnActionState,
    FormData
  >(receiveReturnAction.bind(null, returnId), INITIAL_RETURN_ACTION_STATE);
  const noteError = state.fieldErrors?.note;
  const itemsError = state.fieldErrors?.items;
  const generalError =
    state.status === "error" && state.message && !noteError && !itemsError
      ? state.message
      : null;

  return (
    <section className={styles.panel} aria-labelledby="return-receive-heading">
      <h2 id="return-receive-heading" className={styles.panelTitle}>
        Nhận lại hàng
      </h2>
      <p className={styles.panelHint}>
        Chỉ phần bán lại được cộng tồn kho và ghi lịch sử; hàng hỏng chỉ ghi
        nhận số lượng. Mỗi món phải nhập cả hai số, tổng bằng số lượng trả.
      </p>
      <form
        noValidate
        className={styles.field}
        onSubmit={(event) => submitWithAction(event, pending, dispatch)}
      >
        {generalError ? (
          <p role="alert" className={styles.formAlertError}>
            {generalError}
          </p>
        ) : null}
        {state.status === "success" && state.message ? (
          <p role="status" className={styles.formAlertSuccess}>
            {state.message}
          </p>
        ) : null}
        {itemsError ? (
          <p role="alert" className={styles.fieldError}>
            {itemsError}
          </p>
        ) : null}
        <ul className={styles.receiveList}>
          {items.map((item) => (
            <li key={item.id} className={styles.receiveItem}>
              <p>
                <strong>{item.productName}</strong> — {item.variantName}
              </p>
              <p className={styles.subText}>Số lượng trả: {item.quantity}</p>
              <div className={styles.quantityGrid}>
                <div className={styles.field}>
                  <label
                    htmlFor={`restock-${item.id}`}
                    className={styles.label}
                  >
                    Bán lại được
                  </label>
                  <input
                    id={`restock-${item.id}`}
                    name={`restock-${item.id}`}
                    type="text"
                    inputMode="numeric"
                    pattern="\d*"
                    maxLength={7}
                    defaultValue={String(item.quantity)}
                    className={styles.input}
                  />
                </div>
                <div className={styles.field}>
                  <label
                    htmlFor={`damaged-${item.id}`}
                    className={styles.label}
                  >
                    Hàng hỏng
                  </label>
                  <input
                    id={`damaged-${item.id}`}
                    name={`damaged-${item.id}`}
                    type="text"
                    inputMode="numeric"
                    pattern="\d*"
                    maxLength={7}
                    defaultValue="0"
                    className={styles.input}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className={styles.field}>
          <label htmlFor="return-receive-note" className={styles.label}>
            Ghi chú nhận hàng (không bắt buộc)
          </label>
          <textarea
            id="return-receive-note"
            name="note"
            rows={2}
            maxLength={RETURN_MAX_NOTE_LENGTH}
            className={styles.textarea}
            aria-invalid={noteError ? true : undefined}
            aria-describedby={
              noteError
                ? "return-receive-note-error"
                : "return-receive-note-hint"
            }
          />
          {noteError ? (
            <p id="return-receive-note-error" className={styles.fieldError}>
              {noteError}
            </p>
          ) : (
            <p id="return-receive-note-hint" className={styles.hint}>
              Tối đa {RETURN_MAX_NOTE_LENGTH} ký tự.
            </p>
          )}
        </div>
        <div className={styles.buttonRow}>
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={pending}
          >
            {pending ? "Đang lưu…" : "Xác nhận đã nhận hàng"}
          </button>
        </div>
      </form>
    </section>
  );
}

function RefundForm({
  returnId,
  maxRefundable,
}: {
  returnId: string;
  maxRefundable: number;
}) {
  const [state, dispatch, pending] = useActionState<
    ReturnActionState,
    FormData
  >(refundReturnAction.bind(null, returnId), INITIAL_RETURN_ACTION_STATE);
  const amountError = state.fieldErrors?.amount;
  const methodError = state.fieldErrors?.method;
  const generalError =
    state.status === "error" &&
    state.message &&
    !amountError &&
    !methodError
      ? state.message
      : null;

  return (
    <section className={styles.panel} aria-labelledby="return-refund-heading">
      <h2 id="return-refund-heading" className={styles.panelTitle}>
        Ghi nhận hoàn tiền
      </h2>
      <p className={styles.panelHint}>
        Chỉ ghi sổ hoàn tiền, không tự chuyển tiền và không đổi tồn kho. Tối đa{" "}
        {formatVnd(maxRefundable)} (giá trị món đã trả cộng phí giao chưa hoàn).
      </p>
      <form
        noValidate
        className={styles.field}
        onSubmit={(event) => submitWithAction(event, pending, dispatch)}
      >
        {generalError ? (
          <p role="alert" className={styles.formAlertError}>
            {generalError}
          </p>
        ) : null}
        {state.status === "success" && state.message ? (
          <p role="status" className={styles.formAlertSuccess}>
            {state.message}
          </p>
        ) : null}
        <div className={styles.field}>
          <label htmlFor="return-refund-amount" className={styles.label}>
            Số tiền đã hoàn (đồng)
          </label>
          <input
            id="return-refund-amount"
            name="amount"
            type="text"
            inputMode="numeric"
            pattern="\d*"
            maxLength={10}
            className={styles.input}
            aria-invalid={amountError ? true : undefined}
            aria-describedby={
              amountError ? "return-refund-amount-error" : undefined
            }
          />
          {amountError ? (
            <p id="return-refund-amount-error" className={styles.fieldError}>
              {amountError}
            </p>
          ) : null}
        </div>
        <div className={styles.field}>
          <label htmlFor="return-refund-method" className={styles.label}>
            Cách hoàn tiền
          </label>
          <select
            id="return-refund-method"
            name="method"
            defaultValue="chuyen_khoan"
            className={styles.select}
            aria-invalid={methodError ? true : undefined}
          >
            {REFUND_METHOD_VALUES.map((method) => (
              <option key={method} value={method}>
                {REFUND_METHOD_LABELS[method]}
              </option>
            ))}
          </select>
          {methodError ? (
            <p className={styles.fieldError}>{methodError}</p>
          ) : null}
        </div>
        <div className={styles.buttonRow}>
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={pending}
          >
            {pending ? "Đang lưu…" : "Ghi nhận đã hoàn tiền"}
          </button>
        </div>
      </form>
    </section>
  );
}

export function ReturnControls({
  returnId,
  status,
  items,
  maxRefundable,
}: ReturnControlsProps) {
  if (status === "cho_duyet") {
    return <ReviewForm returnId={returnId} />;
  }
  if (status === "da_duyet") {
    return <ReceiveForm returnId={returnId} items={items} />;
  }
  if (status === "da_nhan_hang") {
    return <RefundForm returnId={returnId} maxRefundable={maxRefundable} />;
  }
  return null;
}
