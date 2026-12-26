"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import base from "../../../dat-hang/checkout.module.css";
import {
  checkPhotoSelection,
  INITIAL_RETURN_STATE,
  KEN_SAO_NOTE,
  RETURN_MAX_DESCRIPTION_LENGTH,
  RETURN_MAX_PHOTOS,
  RETURN_MAX_PHOTO_BYTES,
  RETURN_REASON_LABELS,
  RETURN_REASON_VALUES,
  type ReturnFormState,
} from "@/lib/returns";
import { formatVnd } from "@/lib/money";
import type { CustomerReturnItem } from "@/lib/return-service";
import { submitReturnRequestAction } from "./actions";
import styles from "./returns.module.css";

type ReturnFormProps = {
  orderId: string;
  items: CustomerReturnItem[];
};

const PHOTO_MAX_SIDE = 1600;

/** Ảnh điện thoại thường 3 tới 8 MB, thu nhỏ ngay trên máy khách để vừa giới hạn gửi. */
async function shrinkPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    // JPEG không có nền trong suốt, không tô trắng thì ảnh PNG bị nền đen.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.85),
    );
    return blob && blob.size < file.size
      ? new File([blob], file.name, { type: blob.type })
      : file;
  } catch {
    // Không đọc được thì gửi nguyên file, server kiểm và báo lỗi loại file.
    return file;
  }
}

function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
}

export function ReturnForm({ orderId, items }: ReturnFormProps) {
  const [state, dispatch, pending] = useActionState<ReturnFormState, FormData>(
    submitReturnRequestAction.bind(null, orderId),
    INITIAL_RETURN_STATE,
  );
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [selectedPhotos, setSelectedPhotos] = useState<File[]>([]);
  const [shrinking, setShrinking] = useState(false);
  const selectionRef = useRef(0);
  const [clientPhotoError, setClientPhotoError] = useState<string | null>(null);
  const errors = state.fieldErrors ?? {};
  const photoSelection =
    selectedPhotos.length > 0
      ? checkPhotoSelection(selectedPhotos)
      : { ok: true as const, totalBytes: 0 };
  const photoError = clientPhotoError ?? errors.photos;

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [state, clientPhotoError]);

  useEffect(() => {
    if (state.status === "success") {
      router.refresh();
    }
  }, [state.status, router]);

  async function selectPhotos(files: File[]) {
    const selection = (selectionRef.current += 1);
    setClientPhotoError(null);
    setSelectedPhotos(files);
    if (files.length === 0 || files.length > RETURN_MAX_PHOTOS) {
      setShrinking(false);
      return;
    }
    setShrinking(true);
    const photos = await Promise.all(files.map(shrinkPhoto));
    // Khách đã chọn lại trong lúc đang thu nhỏ thì bỏ kết quả cũ.
    if (selection !== selectionRef.current) return;
    setSelectedPhotos(photos);
    setShrinking(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || shrinking) return;
    const check = checkPhotoSelection(selectedPhotos);
    if (!check.ok) {
      setClientPhotoError(check.error);
      return;
    }
    setClientPhotoError(null);
    const formData = new FormData(event.currentTarget);
    formData.delete("photos");
    for (const photo of selectedPhotos) formData.append("photos", photo);
    startTransition(() => dispatch(formData));
  }

  return (
    <form
      ref={formRef}
      noValidate
      className={base.group}
      onSubmit={handleSubmit}
    >
      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={base.alert}
        >
          {state.message}
        </p>
      ) : null}

      <div className={base.field}>
        <label htmlFor="return-phone">Số điện thoại lúc đặt hàng</label>
        <input
          id="return-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          maxLength={30}
          className={base.input}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={
            errors.phone ? "return-phone-error" : "return-phone-hint"
          }
        />
        {errors.phone ? (
          <p id="return-phone-error" className={base.error}>
            {errors.phone}
          </p>
        ) : (
          <p id="return-phone-hint" className={base.muted}>
            Nhập đúng số điện thoại đã dùng khi đặt hàng, hoặc để trống nếu bạn
            đang đăng nhập đúng tài khoản đặt đơn.
          </p>
        )}
      </div>

      <fieldset className={base.group}>
        <legend>Món cần đổi trả</legend>
        {errors.items ? (
          <p role="alert" className={base.error}>
            {errors.items}
          </p>
        ) : null}
        <ul className={styles.itemList}>
          {items.map((item) => (
            <li key={item.id} className={styles.itemCard}>
              <label className={styles.itemCheck}>
                <input
                  type="checkbox"
                  name={`chon-${item.id}`}
                  value="1"
                />
                <span>
                  <strong>{item.productName}</strong> — {item.variantName}
                </span>
              </label>
              <p className={base.muted}>
                Đã mua {item.quantity}, còn được trả {item.remainingQuantity} ×{" "}
                {formatVnd(item.unitPrice)}
              </p>
              <div className={base.field}>
                <label htmlFor={`sl-${item.id}`}>Số lượng trả</label>
                <input
                  id={`sl-${item.id}`}
                  name={`sl-${item.id}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={item.remainingQuantity}
                  step={1}
                  defaultValue={1}
                  className={base.input}
                />
              </div>
              {item.isKenSao ? (
                <p className={styles.kenSaoNote}>
                  <strong>Lưu ý:</strong> {KEN_SAO_NOTE}.
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </fieldset>

      <div className={base.field}>
        <label htmlFor="return-reason">Lý do đổi trả</label>
        <select
          id="return-reason"
          name="reason"
          defaultValue=""
          className={base.input}
          aria-invalid={errors.reason ? true : undefined}
          aria-describedby={errors.reason ? "return-reason-error" : undefined}
        >
          <option value="">Chọn lý do</option>
          {RETURN_REASON_VALUES.map((reason) => (
            <option key={reason} value={reason}>
              {RETURN_REASON_LABELS[reason]}
            </option>
          ))}
        </select>
        {errors.reason ? (
          <p id="return-reason-error" className={base.error}>
            {errors.reason}
          </p>
        ) : null}
      </div>

      <div className={base.field}>
        <label htmlFor="return-description">Mô tả tình trạng hàng</label>
        <textarea
          id="return-description"
          name="description"
          rows={4}
          maxLength={RETURN_MAX_DESCRIPTION_LENGTH}
          className={base.input}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={
            errors.description
              ? "return-description-error"
              : "return-description-hint"
          }
        />
        {errors.description ? (
          <p id="return-description-error" className={base.error}>
            {errors.description}
          </p>
        ) : (
          <p id="return-description-hint" className={base.muted}>
            Tối đa {RETURN_MAX_DESCRIPTION_LENGTH} ký tự.
          </p>
        )}
      </div>

      <div className={base.field}>
        <label htmlFor="return-photos">Ảnh tình trạng hàng</label>
        <input
          id="return-photos"
          name="photos"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className={styles.fileInput}
          aria-invalid={photoError ? true : undefined}
          aria-describedby={
            photoError ? "return-photos-error" : "return-photos-hint"
          }
          onChange={(event) =>
            selectPhotos(Array.from(event.currentTarget.files ?? []))
          }
        />
        <p id="return-photos-hint" className={base.muted}>
          Tối đa {RETURN_MAX_PHOTOS} ảnh JPEG, PNG hoặc WebP. Ảnh lớn được tự
          thu nhỏ trước khi gửi.
        </p>
        <p
          className={
            shrinking || photoSelection.ok ? base.muted : base.warning
          }
          aria-live="polite"
        >
          {selectedPhotos.length === 0
            ? "Chưa chọn ảnh nào."
            : shrinking
              ? "Đang thu nhỏ ảnh…"
              : photoSelection.ok
              ? `Đã chọn ${selectedPhotos.length} ảnh, tổng ${formatBytes(photoSelection.totalBytes)} / tối đa ${formatBytes(RETURN_MAX_PHOTO_BYTES)}.`
              : photoSelection.error}
        </p>
        {photoError ? (
          <p id="return-photos-error" role="alert" className={base.error}>
            {photoError}
          </p>
        ) : null}
      </div>

      <p>
        <button
          type="submit"
          className={base.primaryAction}
          disabled={pending || shrinking || !photoSelection.ok}
        >
          {pending ? "Đang gửi…" : "Gửi yêu cầu đổi trả"}
        </button>
      </p>
    </form>
  );
}
