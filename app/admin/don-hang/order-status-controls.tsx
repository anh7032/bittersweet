"use client";

import { useActionState, useState, type FormEvent } from "react";
import { ORDER_STATUS_LABELS } from "@/lib/admin";
import {
  allowedOrderTransitions,
  INITIAL_ORDER_ACTION_STATE,
  orderStatusSchema,
  orderTransitionActionLabel,
  requiresStatusNote,
  statusNoteRequiredMessage,
  type OrderActionState,
  type OrderStatus,
} from "@/lib/order-status";
import { submitWithoutReset } from "../san-pham/_components/submit-without-reset";
import { changeOrderStatusAction } from "./actions";
import styles from "./orders.module.css";

type OrderStatusControlsProps = {
  orderId: string;
  status: OrderStatus;
  delivery: string | null;
};

function cancelConfirmText(from: OrderStatus): string {
  switch (from) {
    case "dang_giao":
      return "Khách không nhận hàng và hàng đã về lại tiệm? Xác nhận hủy sẽ cộng lại tồn kho đã xuất giao.";
    case "can_xu_ly":
      return "Xác nhận hủy đơn cần xử lý? Nếu hàng còn đang giữ cho đơn, tồn kho sẽ được cộng lại; nếu hàng đã trả về kho lúc hết hạn thì không cộng thêm.";
    case "cho_thanh_toan":
      return "Xác nhận hủy đơn chờ thanh toán? Hàng đang giữ cho đơn sẽ được trả về kho.";
    default:
      return "Xác nhận hủy đơn? Hàng đang giữ cho đơn sẽ được trả về kho.";
  }
}

export function OrderStatusControls({
  orderId,
  status,
  delivery,
}: OrderStatusControlsProps) {
  const transitions = allowedOrderTransitions(status, delivery);
  const cancelAllowed = transitions.includes("da_huy");
  const otherTransitions = transitions.filter((to) => to !== "da_huy");

  const [state, formAction, isPending] = useActionState<
    OrderActionState,
    FormData
  >(
    changeOrderStatusAction.bind(null, orderId),
    INITIAL_ORDER_ACTION_STATE,
  );
  const [note, setNote] = useState("");
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [prevStatus, setPrevStatus] = useState(status);

  // Đổi trạng thái xong thì xóa lý do và đóng bước xác nhận của trạng thái cũ.
  if (prevStatus !== status) {
    setPrevStatus(status);
    setNote("");
    setConfirmingCancel(false);
    setClientError(null);
  }

  const noteError = clientError ?? state.fieldErrors?.note;
  const generalError =
    state.status === "error" &&
    state.message &&
    !state.fieldErrors?.note &&
    !clientError
      ? state.message
      : null;

  const noteLabel =
    status === "can_xu_ly"
      ? "Lý do xử lý đơn (bắt buộc)"
      : cancelAllowed
        ? "Lý do / ghi chú (bắt buộc khi hủy đơn)"
        : "Ghi chú (không bắt buộc)";
  const helperText =
    status === "can_xu_ly"
      ? "Đơn cần xử lý bắt buộc ghi lý do, kể cả khi xác nhận lại đơn. Hệ thống kiểm tra lại trạng thái và tồn kho ở server."
      : cancelAllowed
        ? "Hủy đơn bắt buộc ghi lý do. Hệ thống kiểm tra lại trạng thái và tồn kho ở server."
        : "Hệ thống kiểm tra lại trạng thái và tồn kho ở server.";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const { submitter } = event.nativeEvent as SubmitEvent;
    const rawTo = (submitter as HTMLButtonElement | null)?.value ?? "";
    const parsedTo = orderStatusSchema.safeParse(rawTo);
    if (!parsedTo.success) {
      event.preventDefault();
      return;
    }

    const to = parsedTo.data;

    if (to === "da_huy" && !confirmingCancel) {
      event.preventDefault();
      if (note.trim().length === 0) {
        setClientError(statusNoteRequiredMessage(status, to));
        return;
      }
      setClientError(null);
      setConfirmingCancel(true);
      return;
    }

    if (
      requiresStatusNote(status, to) &&
      note.trim().length === 0
    ) {
      event.preventDefault();
      setClientError(statusNoteRequiredMessage(status, to));
      return;
    }

    setClientError(null);
    if (to !== "da_huy") {
      setConfirmingCancel(false);
    }
    submitWithoutReset(formAction)(event);
  }

  return (
    <section className={styles.panel} aria-labelledby="order-status-heading">
      <h2 id="order-status-heading" className={styles.panelTitle}>
        Đổi trạng thái đơn
      </h2>

      {transitions.length === 0 ? (
        <p className={styles.noActions}>
          Đơn ở trạng thái “{ORDER_STATUS_LABELS[status]}” không còn thao tác
          chuyển trạng thái.
        </p>
      ) : (
        <form
          action={formAction}
          onSubmit={handleSubmit}
          className={styles.statusForm}
          noValidate
        >
          <input type="hidden" name="fromStatus" value={status} />
          <p className={styles.panelHint}>{helperText}</p>

          {generalError ? (
            <p className={styles.formAlertError} role="alert">
              {generalError}
            </p>
          ) : null}
          {state.status === "success" && state.message ? (
            <p className={styles.formAlertSuccess} role="status">
              {state.message}
            </p>
          ) : null}

          <div className={styles.field}>
            <label htmlFor="order-status-note" className={styles.label}>
              {noteLabel}
            </label>
            <textarea
              id="order-status-note"
              name="note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                if (clientError) setClientError(null);
              }}
              className={styles.textarea}
              placeholder={
                status === "can_xu_ly"
                  ? "Ví dụ: Khách chuyển khoản muộn, xác nhận lại đơn"
                  : "Ví dụ: Khách không nghe máy, hết hàng màu…"
              }
              aria-invalid={noteError ? "true" : undefined}
              aria-describedby={
                noteError ? "order-status-note-error" : "order-status-note-hint"
              }
            />
            {noteError ? (
              <p id="order-status-note-error" className={styles.fieldError}>
                {noteError}
              </p>
            ) : (
              <p id="order-status-note-hint" className={styles.hint}>
                Tối đa 500 ký tự.
              </p>
            )}
          </div>

          <div className={styles.buttonRow}>
            {otherTransitions.map((to, index) => (
              <button
                key={to}
                type="submit"
                name="toStatus"
                value={to}
                className={
                  index === 0 ? styles.primaryButton : styles.secondaryButton
                }
                disabled={isPending}
              >
                {isPending
                  ? "Đang lưu..."
                  : orderTransitionActionLabel(status, to)}
              </button>
            ))}
            {cancelAllowed && !confirmingCancel ? (
              <button
                type="submit"
                name="toStatus"
                value="da_huy"
                className={styles.dangerButton}
                disabled={isPending}
              >
                {isPending ? "Đang lưu..." : "Hủy đơn"}
              </button>
            ) : null}
          </div>

          {cancelAllowed && confirmingCancel ? (
            <div
              className={styles.confirmBox}
              role="group"
              aria-labelledby="order-cancel-confirm-title"
            >
              <p
                id="order-cancel-confirm-title"
                className={styles.confirmTitle}
              >
                Xác nhận hủy đơn
              </p>
              <p className={styles.confirmText}>
                {cancelConfirmText(status)}
              </p>
              <div className={styles.confirmActions}>
                <button
                  type="submit"
                  name="toStatus"
                  value="da_huy"
                  className={styles.dangerButton}
                  disabled={isPending}
                >
                  {isPending ? "Đang lưu..." : "Xác nhận hủy đơn"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => setConfirmingCancel(false)}
                  disabled={isPending}
                >
                  Không hủy
                </button>
              </div>
            </div>
          ) : null}
        </form>
      )}
    </section>
  );
}
