"use client";

import { useActionState, useState, useTransition } from "react";
import {
  deleteMediaAction,
  moveMediaAction,
  uploadMediaAction,
} from "../actions";
import styles from "../products.module.css";
import { submitWithoutReset } from "./submit-without-reset";
import { GENERIC_ACTION_ERROR_MESSAGE } from "@/lib/admin-products";
import {
  SELF_SHOT_AUTHOR,
  SELF_SHOT_LICENSE,
  SELF_SHOT_SOURCE,
  type AdminMediaItem,
  type MediaFormState,
  type MediaFormValues,
  type MediaMoveDirection,
} from "@/lib/media";

const EMPTY_MEDIA_VALUES: MediaFormValues = {
  alt: "",
  sourceUrl: "",
  author: "",
  license: "",
};

type VariantOption = { id: string; name: string };

function UploadMediaForm({
  productId,
  variants,
}: {
  productId: string;
  variants: VariantOption[];
}) {
  const boundAction = uploadMediaAction.bind(null, productId);
  const [state, formAction, isPending] = useActionState<
    MediaFormState,
    FormData
  >(boundAction, { status: "idle", resetKey: 0 });

  const [values, setValues] = useState<MediaFormValues>(EMPTY_MEDIA_VALUES);
  const [lastResetKey, setLastResetKey] = useState(0);
  // Giữ lựa chọn sau mỗi lần tải để chụp nhiều ảnh cho cùng một món.
  const [variantId, setVariantId] = useState("");

  if (
    state.status === "success" &&
    (state.resetKey ?? 0) !== lastResetKey
  ) {
    setLastResetKey(state.resetKey ?? 0);
    setValues(EMPTY_MEDIA_VALUES);
  }

  function updateField<K extends keyof MediaFormValues>(
    key: K,
    value: MediaFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  function fillSelfShot() {
    setValues((prev) => ({
      ...prev,
      sourceUrl: SELF_SHOT_SOURCE,
      author: SELF_SHOT_AUTHOR,
      license: SELF_SHOT_LICENSE,
    }));
  }

  const fieldErrors = state.fieldErrors ?? {};

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className={styles.mediaForm}
      noValidate
    >
      <div>
        <h3 className={styles.mediaFormTitle}>Tải ảnh hoặc âm thanh</h3>
        <p className={styles.panelNote}>
          Mỗi lần tải một file. Chỉ nhận ảnh JPEG, PNG, WebP hoặc âm thanh MP3,
          tối đa 4 MB. Hệ thống kiểm nội dung file và tự đặt tên file trên kho.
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
        <div className={`${styles.field} ${styles.fieldFull}`}>
          <label htmlFor="media-file" className={styles.label}>
            File ảnh hoặc âm thanh *
          </label>
          <input
            key={`media-file-${state.resetKey ?? 0}`}
            id="media-file"
            name="file"
            type="file"
            accept="image/jpeg,image/png,image/webp,audio/mpeg"
            aria-invalid={Boolean(fieldErrors.file)}
            aria-describedby={
              fieldErrors.file ? "err-media-file" : "hint-media-file"
            }
            className={styles.fileInput}
          />
          {fieldErrors.file ? (
            <p id="err-media-file" className={styles.fieldError}>
              {fieldErrors.file}
            </p>
          ) : (
            <p id="hint-media-file" className={styles.hint}>
              Nhận ảnh JPEG, PNG, WebP và âm thanh MP3. Không nhận SVG. File
              đổi đuôi sẽ bị từ chối.
            </p>
          )}
        </div>

        {variants.length > 0 ? (
          <div className={`${styles.field} ${styles.fieldFull}`}>
            <label htmlFor="media-variant" className={styles.label}>
              File này của
            </label>
            <select
              id="media-variant"
              name="variantId"
              value={variantId}
              onChange={(e) => setVariantId(e.target.value)}
              className={styles.select}
            >
              <option value="">Cả sản phẩm</option>
              {variants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  Riêng {variant.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className={`${styles.field} ${styles.fieldFull}`}>
          <label htmlFor="media-alt" className={styles.label}>
            Mô tả (alt) *
          </label>
          <input
            id="media-alt"
            name="alt"
            type="text"
            required
            maxLength={500}
            value={values.alt}
            onChange={(e) => updateField("alt", e.target.value)}
            aria-invalid={Boolean(fieldErrors.alt)}
            aria-describedby={
              fieldErrors.alt ? "err-media-alt" : "hint-media-alt"
            }
            className={styles.input}
          />
          {fieldErrors.alt ? (
            <p id="err-media-alt" className={styles.fieldError}>
              {fieldErrors.alt}
            </p>
          ) : (
            <p id="hint-media-alt" className={styles.hint}>
              Bản thu thì ghi tên bài. Hai món cùng danh mục có bản thu trùng
              tên bài sẽ được đưa vào trang Nghe so sánh.
            </p>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor="media-source" className={styles.label}>
            Link nguồn *
          </label>
          <input
            id="media-source"
            name="sourceUrl"
            type="text"
            inputMode="url"
            required
            maxLength={500}
            placeholder="https://..."
            value={values.sourceUrl}
            onChange={(e) => updateField("sourceUrl", e.target.value)}
            aria-invalid={Boolean(fieldErrors.sourceUrl)}
            aria-describedby={
              fieldErrors.sourceUrl ? "err-media-source" : undefined
            }
            className={styles.input}
          />
          {fieldErrors.sourceUrl ? (
            <p id="err-media-source" className={styles.fieldError}>
              {fieldErrors.sourceUrl}
            </p>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor="media-author" className={styles.label}>
            Tác giả *
          </label>
          <input
            id="media-author"
            name="author"
            type="text"
            required
            maxLength={200}
            value={values.author}
            onChange={(e) => updateField("author", e.target.value)}
            aria-invalid={Boolean(fieldErrors.author)}
            aria-describedby={fieldErrors.author ? "err-media-author" : undefined}
            className={styles.input}
          />
          {fieldErrors.author ? (
            <p id="err-media-author" className={styles.fieldError}>
              {fieldErrors.author}
            </p>
          ) : null}
        </div>

        <div className={`${styles.field} ${styles.fieldFull}`}>
          <label htmlFor="media-license" className={styles.label}>
            Giấy phép *
          </label>
          <input
            id="media-license"
            name="license"
            type="text"
            required
            maxLength={300}
            value={values.license}
            onChange={(e) => updateField("license", e.target.value)}
            aria-invalid={Boolean(fieldErrors.license)}
            aria-describedby={
              fieldErrors.license ? "err-media-license" : undefined
            }
            className={styles.input}
          />
          {fieldErrors.license ? (
            <p id="err-media-license" className={styles.fieldError}>
              {fieldErrors.license}
            </p>
          ) : null}
        </div>
      </div>

      <div className={styles.formButtons}>
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={isPending}
        >
          {isPending ? "Đang tải lên..." : "Tải lên"}
        </button>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={isPending}
          onClick={fillSelfShot}
        >
          Ảnh do tiệm tự chụp
        </button>
      </div>
      <p className={styles.hint}>
        Nút “Ảnh do tiệm tự chụp” điền nhanh nguồn, tác giả và giấy phép cho ảnh
        tiệm tự chụp; vẫn sửa lại được trước khi tải lên.
      </p>
    </form>
  );
}

function MediaItemCard({
  productId,
  item,
  variantName,
  index,
  total,
}: {
  productId: string;
  item: AdminMediaItem;
  variantName?: string;
  index: number;
  total: number;
}) {
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleMove(direction: MediaMoveDirection) {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await moveMediaAction(productId, item.id, direction);
        if (!result.ok) {
          setFeedback({ type: "error", message: result.error });
          return;
        }
        setFeedback({
          type: "success",
          message:
            direction === "up"
              ? "Đã đưa lên trước."
              : "Đã đưa xuống sau.",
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
        const result = await deleteMediaAction(productId, item.id);
        if (!result.ok) {
          setFeedback({ type: "error", message: result.error });
        }
      } catch {
        setFeedback({ type: "error", message: GENERIC_ACTION_ERROR_MESSAGE });
      }
    });
  }

  const isImage = item.kind === "image";
  const isHttpSource = /^https?:\/\//i.test(item.sourceUrl);

  return (
    <li className={styles.mediaCard}>
      <div className={styles.mediaPreview}>
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- xem trước ảnh công khai trên kho, kích thước tùy ảnh chụp
          <img
            src={item.url}
            alt={item.alt}
            className={styles.mediaImage}
            loading="lazy"
          />
        ) : (
          <div className={styles.mediaAudioWrap}>
            <span className={styles.mediaKind}>Âm thanh MP3</span>
            <audio
              controls
              preload="metadata"
              src={item.url}
              className={styles.mediaAudio}
            >
              Trình duyệt không hỗ trợ phát âm thanh.
            </audio>
          </div>
        )}
      </div>

      <div className={styles.mediaBody}>
        <div className={styles.mediaTop}>
          <p className={styles.mediaAlt}>{item.alt}</p>
          <span
            className={`${styles.mediaBadge} ${
              isImage ? styles.mediaBadgeImage : styles.mediaBadgeAudio
            }`}
          >
            {isImage ? "Ảnh" : "Âm thanh"}
          </span>
        </div>

        <dl className={styles.mediaMeta}>
          {variantName ? (
            <div>
              <dt>Dùng cho</dt>
              <dd>{variantName}</dd>
            </div>
          ) : null}
          <div>
            <dt>Nguồn</dt>
            <dd>
              {isHttpSource ? (
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.mediaSourceLink}
                >
                  {item.sourceUrl}
                </a>
              ) : (
                item.sourceUrl
              )}
            </dd>
          </div>
          <div>
            <dt>Tác giả</dt>
            <dd>{item.author}</dd>
          </div>
          <div>
            <dt>Giấy phép</dt>
            <dd>{item.license}</dd>
          </div>
        </dl>

        {feedback ? (
          <p
            className={`${styles.alert} ${
              feedback.type === "error"
                ? styles.alertError
                : styles.alertSuccess
            }`}
            role={feedback.type === "error" ? "alert" : "status"}
          >
            {feedback.message}
          </p>
        ) : null}

        {isPending ? (
          <p className={styles.hint} role="status">
            Đang lưu thay đổi...
          </p>
        ) : null}

        <div className={styles.formButtons}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={isPending || index === 0}
            onClick={() => handleMove("up")}
            aria-label={`Đưa “${item.alt}” lên trước`}
          >
            Lên
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={isPending || index === total - 1}
            onClick={() => handleMove("down")}
            aria-label={`Đưa “${item.alt}” xuống sau`}
          >
            Xuống
          </button>
          {confirmDelete ? (
            <>
              <button
                type="button"
                className={styles.dangerButton}
                disabled={isPending}
                onClick={handleDelete}
                aria-label={`Xác nhận xóa “${item.alt}”`}
              >
                Xác nhận xóa
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isPending}
                onClick={() => setConfirmDelete(false)}
              >
                Không xóa
              </button>
            </>
          ) : (
            <button
              type="button"
              className={styles.dangerButton}
              disabled={isPending}
              onClick={() => setConfirmDelete(true)}
              aria-label={`Xóa “${item.alt}”`}
            >
              Xóa
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function MediaManager({
  productId,
  initialItems,
  variants,
  loadError,
}: {
  productId: string;
  initialItems: AdminMediaItem[];
  variants: VariantOption[];
  loadError?: string;
}) {
  return (
    <section className={styles.panel} aria-labelledby="tieu-de-media">
      <div>
        <h2 id="tieu-de-media" className={styles.panelHeading}>
          Ảnh và âm thanh ({initialItems.length})
        </h2>
        <p className={styles.panelNote}>
          Ảnh chụp thật của tiệm, mỗi file tối đa 4 MB. Bắt buộc ghi mô tả,
          nguồn, tác giả và giấy phép cho từng file. Thứ tự ở đây là thứ tự
          hiển thị trên trang sản phẩm.
        </p>
      </div>

      {loadError ? (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {loadError}
        </p>
      ) : initialItems.length === 0 ? (
        <p className={styles.panelNote}>
          Sản phẩm chưa có ảnh hoặc âm thanh nào. Tải file đầu tiên bên dưới.
        </p>
      ) : (
        <ul className={styles.mediaList}>
          {initialItems.map((item, index) => (
            <MediaItemCard
              key={item.id}
              productId={productId}
              item={item}
              variantName={
                variants.find((variant) => variant.id === item.variantId)?.name
              }
              index={index}
              total={initialItems.length}
            />
          ))}
        </ul>
      )}

      <UploadMediaForm productId={productId} variants={variants} />
    </section>
  );
}
