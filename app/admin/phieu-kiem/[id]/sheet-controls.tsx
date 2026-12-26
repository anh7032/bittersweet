"use client";

import { useState, useTransition } from "react";
import form from "../../san-pham/products.module.css";
import { deleteInspectionAction } from "../actions";

export function SheetControls({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <div className={form.formButtons}>
        <button
          type="button"
          className={form.primaryButton}
          onClick={() => window.print()}
        >
          In tem
        </button>
        {confirming ? (
          <>
            <button
              type="button"
              className={form.dangerButton}
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await deleteInspectionAction(id);
                  setFailed(!result.ok);
                })
              }
            >
              {pending ? "Đang xóa..." : "Xác nhận xóa"}
            </button>
            <button
              type="button"
              className={form.secondaryButton}
              onClick={() => setConfirming(false)}
            >
              Không xóa
            </button>
          </>
        ) : (
          <button
            type="button"
            className={form.dangerButton}
            onClick={() => setConfirming(true)}
          >
            Xóa phiếu
          </button>
        )}
      </div>
      <p className={form.hint} role="status">
        {failed
          ? "Chưa xóa được. Tải lại trang rồi thử lại."
          : confirming
            ? "Xóa rồi thì tem đã in sẽ không mở được phiếu nữa."
            : "Phiếu không sửa được. Ghi sai thì xóa rồi lập lại, nhớ in tem mới."}
      </p>
    </div>
  );
}
