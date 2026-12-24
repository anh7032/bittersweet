"use client";

import { useState, useTransition } from "react";
import { deleteProductAction, setProductStatusAction } from "../actions";
import styles from "../products.module.css";
import {
  GENERIC_ACTION_ERROR_MESSAGE,
  PRODUCT_HAS_ORDERS_DELETE_MESSAGE,
  type ProductStatus,
} from "@/lib/admin-products";

type ProductStatusControlsProps = {
  productId: string;
  status: ProductStatus;
  hasOrders: boolean;
};

export function ProductStatusControls({
  productId,
  status,
  hasOrders,
}: ProductStatusControlsProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleStatus(nextStatus: ProductStatus, successMessage: string) {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await setProductStatusAction(productId, nextStatus);
        if (!result.ok) {
          setFeedback({ type: "error", message: result.error });
          return;
        }
        setFeedback({ type: "success", message: successMessage });
      } catch {
        setFeedback({ type: "error", message: GENERIC_ACTION_ERROR_MESSAGE });
      }
    });
  }

  function handleDelete() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await deleteProductAction(productId);
        if (result && !result.ok) {
          setFeedback({ type: "error", message: result.error });
          setConfirmDelete(false);
        }
      } catch (err) {
        // Next.js redirect() ném lỗi nội bộ NEXT_REDIRECT; để nó tiếp tục chuyển trang.
        if (
          err &&
          typeof err === "object" &&
          "digest" in err &&
          typeof err.digest === "string" &&
          err.digest.startsWith("NEXT_REDIRECT")
        ) {
          throw err;
        }
        setFeedback({ type: "error", message: GENERIC_ACTION_ERROR_MESSAGE });
      }
    });
  }

  return (
    <section className={styles.panel} aria-labelledby="tieu-de-trang-thai">
      <h2 id="tieu-de-trang-thai" className={styles.panelHeading}>
        Ẩn hoặc xóa sản phẩm
      </h2>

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
        {status !== "archived" ? (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={isPending}
            onClick={() => handleStatus("archived", "Đã ẩn sản phẩm.")}
          >
            Ẩn sản phẩm
          </button>
        ) : (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={isPending}
            onClick={() => handleStatus("draft", "Đã chuyển về bản nháp.")}
          >
            Chuyển về bản nháp
          </button>
        )}

        {status !== "published" ? (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={isPending}
            onClick={() => handleStatus("published", "Đã đăng bán sản phẩm.")}
          >
            Đăng bán
          </button>
        ) : null}
      </div>

      {hasOrders ? (
        <p className={styles.panelNote}>{PRODUCT_HAS_ORDERS_DELETE_MESSAGE}</p>
      ) : confirmDelete ? (
        <div className={styles.confirmRow}>
          <span className={styles.panelNote}>
            Xóa vĩnh viễn sản phẩm và toàn bộ biến thể chưa có đơn?
          </span>
          <button
            type="button"
            className={styles.dangerButton}
            disabled={isPending}
            onClick={handleDelete}
          >
            {isPending ? "Đang xóa..." : "Xác nhận xóa"}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={isPending}
            onClick={() => setConfirmDelete(false)}
          >
            Hủy
          </button>
        </div>
      ) : (
        <div>
          <button
            type="button"
            className={styles.dangerButton}
            disabled={isPending}
            onClick={() => setConfirmDelete(true)}
          >
            Xóa sản phẩm
          </button>
        </div>
      )}
    </section>
  );
}
