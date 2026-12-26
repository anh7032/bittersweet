"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import form from "../san-pham/products.module.css";
import { createInspectionAction } from "./actions";
import styles from "./inspections.module.css";
import {
  CHECK_ANSWERS,
  INSPECTION_KINDS,
  INSPECTION_MAX_PHOTO_BYTES,
  INSPECTION_MAX_PHOTOS,
  INSPECTION_TEMPLATES,
  type InspectionFormState,
  type InspectionKind,
} from "@/lib/inspections";
import { shrinkPhoto } from "@/lib/shrink-photo";

export function InspectionForm({
  orderItemId,
  defaultKind,
  defaultName,
}: {
  orderItemId: string;
  defaultKind: InspectionKind;
  defaultName: string;
}) {
  const [state, dispatch, pending] = useActionState<InspectionFormState, FormData>(
    createInspectionAction.bind(null, orderItemId),
    { status: "idle" },
  );
  const [kind, setKind] = useState(defaultKind);
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const formRef = useRef<HTMLFormElement>(null);
  const errors: Record<string, string | undefined> = {
    ...state.fieldErrors,
    ...(photoError ? { photos: photoError } : {}),
  };
  const busy = pending || preparing;

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formData = new FormData(event.currentTarget);
    const files = formData
      .getAll("photos")
      .filter((file): file is File => file instanceof File && file.size > 0);
    formData.delete("photos");
    setPhotoError(undefined);

    if (files.length > INSPECTION_MAX_PHOTOS) {
      setPhotoError(`Chọn tối đa ${INSPECTION_MAX_PHOTOS} ảnh.`);
      return;
    }
    setPreparing(true);
    const photos = await Promise.all(files.map(shrinkPhoto));
    setPreparing(false);
    // Cả form phải dưới giới hạn gửi của server.
    if (photos.reduce((sum, { size }) => sum + size, 0) > INSPECTION_MAX_PHOTO_BYTES) {
      setPhotoError("Tổng ảnh quá 4 MB. Bỏ bớt ảnh rồi thử lại.");
      return;
    }
    for (const photo of photos) formData.append("photos", photo);
    startTransition(() => dispatch(formData));
  }

  const errorText = (key: string) =>
    errors[key] ? (
      <p id={`loi-${key}`} className={form.fieldError}>
        {errors[key]}
      </p>
    ) : null;
  const invalid = (key: string) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `loi-${key}` : undefined,
  });

  return (
    <form ref={formRef} onSubmit={submit} className={form.panel} noValidate>
      {state.message ? (
        <p className={`${form.alert} ${form.alertError}`} role="alert">
          {state.message}
        </p>
      ) : null}

      <div className={form.field}>
        <label htmlFor="kind" className={form.label}>
          Mẫu kiểm
        </label>
        <select
          id="kind"
          name="kind"
          value={kind}
          onChange={(event) => setKind(event.target.value as InspectionKind)}
          className={form.select}
        >
          {Object.entries(INSPECTION_KINDS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div key={kind} className={styles.checks}>
        {INSPECTION_TEMPLATES[kind].map(({ key, label, unit }) =>
          unit ? (
            <div key={key} className={form.field}>
              <label htmlFor={`kq-${key}`} className={form.label}>
                {label} ({unit})
              </label>
              <input
                id={`kq-${key}`}
                name={`kq-${key}`}
                type="text"
                inputMode="decimal"
                className={form.input}
                {...invalid(key)}
              />
              {errorText(key)}
            </div>
          ) : (
            <fieldset key={key} className={styles.check}>
              <legend className={form.label}>{label}</legend>
              <div className={styles.answers}>
                {Object.entries(CHECK_ANSWERS).map(([value, text]) => (
                  <label key={value} className={styles.answer}>
                    <input
                      type="radio"
                      name={`kq-${key}`}
                      value={value}
                      {...invalid(key)}
                    />
                    {text}
                  </label>
                ))}
              </div>
              {errorText(key)}
            </fieldset>
          ),
        )}
      </div>

      <div className={form.field}>
        <label htmlFor="note" className={form.label}>
          Ghi chú cho khách
        </label>
        <textarea
          id="note"
          name="note"
          maxLength={2000}
          className={form.textarea}
          {...invalid("note")}
        />
        {errorText("note")}
        <p className={form.hint}>
          Phiếu ai có mã cũng xem được, đừng ghi tên, số điện thoại hay địa chỉ
          khách.
        </p>
      </div>

      <div className={form.field}>
        <label htmlFor="photos" className={form.label}>
          Ảnh lúc kiểm (tối đa {INSPECTION_MAX_PHOTOS})
        </label>
        <input
          id="photos"
          name="photos"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className={form.fileInput}
          {...invalid("photos")}
        />
        {errorText("photos")}
        <p className={form.hint}>Đừng chụp dính nhãn giao hàng.</p>
      </div>

      <div className={form.field}>
        <label htmlFor="inspectorName" className={form.label}>
          Tên người kiểm, khách sẽ thấy
        </label>
        <input
          id="inspectorName"
          name="inspectorName"
          type="text"
          maxLength={80}
          defaultValue={defaultName}
          className={form.input}
          {...invalid("inspectorName")}
        />
        {errorText("inspectorName")}
      </div>

      <div>
        <button type="submit" className={form.primaryButton} disabled={busy}>
          {preparing ? "Đang chuẩn bị ảnh..." : pending ? "Đang lưu..." : "Lưu và lấy mã QR"}
        </button>
      </div>
    </form>
  );
}
