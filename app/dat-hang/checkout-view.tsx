"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { loadCartVariantsAction } from "../gio-hang/actions";
import { placeOrderAction } from "./actions";
import styles from "./checkout.module.css";
import { priceCart, type CartItem, type CartVariant } from "@/lib/cart";
import {
  MIXED_CART_MESSAGE,
  type CheckoutField,
  type CheckoutState,
} from "@/lib/checkout";
import { formatVnd } from "@/lib/money";
import { DELIVERIES, shippingFee, type Delivery } from "@/lib/shipping";
import { SHOP } from "@/lib/shop";
import { saveCart, useCart } from "@/lib/use-cart";

/** Lấy từ hồ sơ của khách đã đăng nhập. */
type Defaults = {
  name: string;
  phone: string;
  email: string;
  address: string;
};

type CheckoutViewProps = {
  isStaff: boolean;
  canOrderSamples: boolean;
  /** Đã có khóa payOS thì khách mới chọn được chuyển khoản. */
  canTransfer: boolean;
  /** Đã có khóa Resend thì mới hỏi email. */
  canEmail: boolean;
  defaults?: Defaults;
};

export function CheckoutView({
  isStaff,
  canOrderSamples,
  canTransfer,
  canEmail,
  defaults,
}: CheckoutViewProps) {
  const router = useRouter();
  const items = useCart();
  const [variants, setVariants] = useState<CartVariant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState(false);
  const orderKey = useRef<string | null>(null);

  const [state, dispatch, pending] = useActionState(
    async (previous: CheckoutState, formData: FormData) => {
      const next = await placeOrderAction(previous, formData).catch(
        (): CheckoutState => ({
          status: "error",
          // Giữ nguyên mã đơn: lần trước có thể đã tới server, gửi lại không ra đơn thứ hai.
          message: "Mất kết nối. Bạn bấm đặt lại, đơn không bị trùng.",
        }),
      );
      if (next.status === "success") {
        setDone(true);
        saveCart([]);
        router.replace(next.href);
      } else if (next.status === "error" && next.reload) {
        setAttempt((value) => value + 1);
      }
      return next;
    },
    { status: "idle" },
  );

  const key = items?.map((item) => item.variantId).join(",");
  useEffect(() => {
    if (!key) return;
    let stale = false;
    loadCartVariantsAction(key.split(","))
      .catch(() => null)
      .then((result) => {
        if (stale) return;
        setFailed(result === null);
        if (result) setVariants(result);
      });
    return () => {
      stale = true;
    };
  }, [key, attempt]);

  if (done) {
    return (
      <p role="status" className={styles.notice}>
        Đã đặt xong, đang mở đơn của bạn…
      </p>
    );
  }
  if (items?.length === 0) {
    return (
      <div className={styles.notice}>
        <p>Giỏ đang trống nên chưa có gì để đặt.</p>
        <Link href="/nhac-cu" className={styles.primaryAction}>
          Xem nhạc cụ
        </Link>
      </div>
    );
  }
  if (failed) {
    return (
      <div className={styles.notice} role="alert">
        <p>Chưa đọc được giá và số còn lại. Giỏ của bạn vẫn còn nguyên.</p>
        <button
          type="button"
          className={styles.primaryAction}
          onClick={() => setAttempt((value) => value + 1)}
        >
          Thử lại
        </button>
      </div>
    );
  }
  if (!items || !variants) {
    return (
      <p role="status" className={styles.notice}>
        Đang tải giỏ hàng…
      </p>
    );
  }

  return (
    <CheckoutForm
      items={items}
      variants={variants}
      isStaff={isStaff}
      canOrderSamples={canOrderSamples}
      canTransfer={canTransfer}
      canEmail={canEmail}
      defaults={defaults}
      state={state}
      pending={pending}
      onSubmit={(formData) => {
        orderKey.current ??= crypto.randomUUID();
        formData.set("idempotencyKey", orderKey.current);
        startTransition(() => dispatch(formData));
      }}
    />
  );
}

type CheckoutFormProps = {
  items: CartItem[];
  variants: CartVariant[];
  isStaff: boolean;
  canOrderSamples: boolean;
  canTransfer: boolean;
  canEmail: boolean;
  defaults?: Defaults;
  state: CheckoutState;
  pending: boolean;
  onSubmit: (formData: FormData) => void;
};

export function CheckoutForm({
  items,
  variants,
  isStaff,
  canOrderSamples,
  canTransfer,
  canEmail,
  defaults,
  state,
  pending,
  onSubmit,
}: CheckoutFormProps) {
  const [delivery, setDelivery] = useState<Delivery>("hcm");
  const [transfer, setTransfer] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const { lines, total: subtotal } = priceCart(items, variants);
  const blocked = lines.some((line) => line.problem);
  const hasSample = lines.some((line) => line.variant?.isSample);
  const mixed = hasSample && lines.some((line) => line.variant?.isSample === false);
  const isGuestTrial = hasSample && canOrderSamples && !isStaff;
  const fee = shippingFee(
    lines.flatMap((line) => line.variant?.shipSize ?? []),
    delivery,
    subtotal,
  );
  const total = subtotal + (fee ?? 0);
  const errors = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const canSubmit =
    !blocked && fee !== null && !mixed && (!hasSample || canOrderSamples);

  // Báo lỗi xong thì đưa con trỏ tới ô sai đầu tiên.
  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [state]);

  function submit(event: FormEvent<HTMLFormElement>) {
    // Tự gửi thay vì để React gửi, vì React xóa trắng form sau mỗi lần gửi.
    event.preventDefault();
    if (pending || !canSubmit) return;
    onSubmit(new FormData(event.currentTarget));
  }

  function field(name: CheckoutField) {
    return {
      id: name,
      name,
      className: styles.input,
      "aria-invalid": errors[name] ? true : undefined,
      "aria-describedby": errors[name] ? `loi-${name}` : undefined,
    };
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      noValidate
      className={styles.layout}
    >
      <div className={styles.fields}>
        {state.status === "error" ? (
          <p role="alert" className={styles.alert}>
            {state.message}
          </p>
        ) : null}
        {isGuestTrial ? (
          <div className={styles.notice}>
            <p>
              <strong>Đây là đơn thử.</strong> Tiệm không giao hàng và không thu
              tiền. Bạn điền thông tin giả cũng được, ví dụ số 0900 000 000.
            </p>
            <p>Thông tin bạn nhập tự xóa sau 7 ngày.</p>
          </div>
        ) : null}

        <fieldset className={styles.group}>
          <legend className={styles.heading}>Cách nhận hàng</legend>
          {Object.entries(DELIVERIES).map(([value, label]) => (
            <label key={value} className={styles.choice}>
              <input
                type="radio"
                name="delivery"
                value={value}
                checked={delivery === value}
                onChange={() => setDelivery(value as Delivery)}
              />
              <span>{label}</span>
            </label>
          ))}
          <p className={styles.muted}>
            {delivery === "tai_tiem"
              ? `${SHOP.address}. Mở cửa ${SHOP.hours}.`
              : delivery === "hcm"
                ? "Không gồm Bình Dương và Bà Rịa – Vũng Tàu cũ, hai nơi này chọn “Giao tỉnh, thành khác”."
                : "Gồm cả Bình Dương và Bà Rịa – Vũng Tàu cũ."}
          </p>
        </fieldset>

        <div className={styles.group}>
          <h2 className={styles.heading}>Người nhận</h2>
          <div className={styles.field}>
            <label htmlFor="name">Họ và tên</label>
            <input type="text" autoComplete="name" maxLength={100} defaultValue={defaults?.name} {...field("name")} />
            <FieldError name="name" message={errors.name} />
          </div>
          <div className={styles.field}>
            <label htmlFor="phone">Số điện thoại</label>
            <input type="tel" autoComplete="tel" maxLength={20} defaultValue={defaults?.phone} {...field("phone")} />
            <FieldError name="phone" message={errors.phone} />
          </div>
          {canEmail && !isGuestTrial ? (
            <div className={styles.field}>
              <label htmlFor="email">Email nhận xác nhận đơn (không bắt buộc)</label>
              <input type="email" autoComplete="email" maxLength={254} defaultValue={defaults?.email} {...field("email")} />
              <FieldError name="email" message={errors.email} />
            </div>
          ) : null}
          {/* Ẩn chứ không gỡ, để đổi cách nhận qua lại không mất địa chỉ đã gõ. */}
          <div className={styles.field} hidden={delivery === "tai_tiem"}>
            <label htmlFor="address">Địa chỉ nhận hàng</label>
            <textarea
              rows={3}
              autoComplete="street-address"
              maxLength={300}
              defaultValue={defaults?.address}
              {...field("address")}
            />
            <FieldError name="address" message={errors.address} />
          </div>
          <div className={styles.field}>
            <label htmlFor="note">Ghi chú cho tiệm (không bắt buộc)</label>
            <textarea rows={2} maxLength={500} {...field("note")} />
            <FieldError name="note" message={errors.note} />
          </div>
        </div>

        {canTransfer && !isGuestTrial ? (
          <fieldset className={styles.group}>
            <legend className={styles.heading}>Cách trả tiền</legend>
            <label className={styles.choice}>
              <input
                type="radio"
                name="paymentMethod"
                value="cod"
                checked={!transfer}
                onChange={() => setTransfer(false)}
              />
              <span>Trả tiền khi nhận hàng</span>
            </label>
            <label className={styles.choice}>
              <input
                type="radio"
                name="paymentMethod"
                value="chuyen_khoan"
                checked={transfer}
                onChange={() => setTransfer(true)}
              />
              <span>Chuyển khoản bằng mã QR</span>
            </label>
          </fieldset>
        ) : null}
      </div>

      <section className={styles.summary} aria-labelledby="don-cua-ban">
        <h2 id="don-cua-ban" className={styles.heading}>
          Đơn của bạn
        </h2>
        <ul className={styles.items}>
          {lines.map((line) => (
            <li key={line.variantId}>
              <span>
                {line.quantity} × {line.variant?.productName ?? "Món không còn bán"}
              </span>
              <span className="price">
                {line.variant ? formatVnd(line.variant.price * line.quantity) : null}
              </span>
            </li>
          ))}
        </ul>
        <dl className={styles.totals} aria-live="polite">
          <div>
            <dt>Tiền hàng</dt>
            <dd className="price">{formatVnd(subtotal)}</dd>
          </div>
          <div>
            <dt>Phí giao</dt>
            <dd className="price">
              {fee === null
                ? "Tiệm báo riêng"
                : fee === 0
                  ? "Miễn phí"
                  : formatVnd(fee)}
            </dd>
          </div>
          <div className={styles.grandTotal}>
            <dt>{fee === null ? "Chưa gồm phí giao" : "Tổng cộng"}</dt>
            <dd className="price">{formatVnd(total)}</dd>
          </div>
        </dl>
        {isGuestTrial ? null : (
          <p className={styles.muted}>
            {transfer
              ? "Bấm đặt hàng xong, web hiện mã QR. Tiệm giữ hàng cho bạn trong 15 phút."
              : delivery === "tai_tiem"
                ? "Trả tiền khi tới tiệm nhận hàng."
                : "Trả tiền mặt khi nhận hàng."}
          </p>
        )}

        <input type="hidden" name="expectedTotal" value={total} />
        <input
          type="hidden"
          name="items"
          value={JSON.stringify(
            items.map(({ variantId, quantity }) => ({ variantId, quantity })),
          )}
        />

        {blocked ? (
          <p className={styles.warning}>
            Có món vừa hết hoặc không đủ số lượng.{" "}
            <Link href="/gio-hang">Sửa giỏ hàng</Link>
          </p>
        ) : fee === null ? (
          <p className={styles.warning}>
            Đơn có hàng cồng kềnh nên phí giao phải báo riêng. Bạn chọn nhận tại
            tiệm, hoặc gọi <a href={SHOP.phoneHref}>{SHOP.phone}</a>.
          </p>
        ) : null}
        {hasSample ? (
          <p className={styles.warning}>
            {mixed
              ? MIXED_CART_MESSAGE
              : canOrderSamples
                ? "Đơn thử: tiệm không giao hàng, không thu tiền."
                : "Giỏ có hàng mẫu để chạy thử web, tiệm chưa bán món này."}
          </p>
        ) : null}

        <button
          type="submit"
          className={styles.primaryAction}
          disabled={pending || !canSubmit}
        >
          {pending ? "Đang đặt…" : isGuestTrial ? "Đặt thử" : "Đặt hàng"}
        </button>
      </section>
    </form>
  );
}

function FieldError({ name, message }: { name: CheckoutField; message?: string }) {
  return message ? (
    <p id={`loi-${name}`} className={styles.error}>
      {message}
    </p>
  ) : null;
}
