"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { encode } from "uqr";
import checkout from "../../dat-hang/checkout.module.css";
import { isWaitingAction, switchToCodAction } from "../actions";
import styles from "./payment.module.css";
import { formatVnd } from "@/lib/money";
import { SHOP } from "@/lib/shop";

const POLL_MS = 4000;

type PaymentViewProps = {
  orderId: string;
  amount: number;
  /** Nội dung chuyển khoản payOS dùng để nhận ra đơn. */
  content: string;
  qrCode: string;
  /** Tính ở server, vì đồng hồ trên máy khách có thể sai. */
  secondsLeft: number;
};

export function PaymentView({
  orderId,
  amount,
  content,
  qrCode,
  secondsLeft,
}: PaymentViewProps) {
  const left = useCountdown(secondsLeft);
  useOrderWatch(orderId);

  if (left <= 0) return <Expired />;

  return (
    <div className={styles.layout}>
      <div className={styles.qrBox}>
        <QrImage text={qrCode} />
        <button
          type="button"
          className={styles.secondary}
          onClick={() => saveQr(qrCode, content)}
        >
          Lưu ảnh mã QR
        </button>
      </div>

      <div className={checkout.group}>
        <dl className={styles.facts}>
          <div>
            <dt>Số tiền</dt>
            <dd className={`price ${styles.amount}`}>{formatVnd(amount)}</dd>
          </div>
          <div>
            <dt>Nội dung chuyển khoản</dt>
            <dd>{content}</dd>
          </div>
          <div>
            <dt>Tiệm giữ hàng cho bạn thêm</dt>
            <dd role="timer" className="price">
              {formatClock(left)}
            </dd>
          </div>
        </dl>
        <ol className={styles.steps}>
          <li>Mở app ngân hàng, chọn quét mã QR.</li>
          <li>
            Đang dùng điện thoại này? Bấm “Lưu ảnh mã QR”, rồi chọn ảnh đó trong
            app ngân hàng.
          </li>
          <li>Giữ nguyên số tiền và nội dung, rồi xác nhận chuyển.</li>
        </ol>
        <p role="status" className={checkout.muted}>
          Đang chờ tiền vào. Trang này tự chuyển khi tiệm nhận được, bạn không
          cần tải lại.
        </p>
        <CodSwitch orderId={orderId} />
      </div>
    </div>
  );
}

type PaymentErrorProps = { orderId: string; expired: boolean };

export function PaymentError({ orderId, expired }: PaymentErrorProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useOrderWatch(orderId);

  if (expired) return <Expired />;

  return (
    <div className={checkout.notice}>
      <p role="alert">
        Chưa tạo được mã QR. Đơn của bạn vẫn được giữ, bạn thử lại hoặc đổi cách
        trả tiền.
      </p>
      <button
        type="button"
        className={checkout.primaryAction}
        disabled={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        {pending ? "Đang thử lại…" : "Thử lại"}
      </button>
      <CodSwitch orderId={orderId} />
    </div>
  );
}

function Expired() {
  return (
    <div className={checkout.notice}>
      <p role="alert">
        <strong>Đã hết thời gian giữ hàng.</strong> Bạn đừng chuyển tiền cho đơn
        này nữa.
      </p>
      <p>
        Nếu đã lỡ chuyển, gọi <a href={SHOP.phoneHref}>{SHOP.phone}</a> để tiệm
        kiểm tra.
      </p>
      <Link href="/nhac-cu" className={checkout.primaryAction}>
        Đặt đơn mới
      </Link>
    </div>
  );
}

function CodSwitch({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function change() {
    startTransition(async () => {
      const ok = await switchToCodAction(orderId).catch(() => false);
      setFailed(!ok);
      if (ok) router.replace(`/don-hang/${orderId}`);
    });
  }

  return (
    <div>
      <button
        type="button"
        className={styles.secondary}
        disabled={pending}
        onClick={change}
      >
        {pending ? "Đang đổi…" : "Đổi sang trả tiền khi nhận hàng"}
      </button>
      {failed ? (
        <p role="alert" className={checkout.error}>
          Chưa đổi được. Bạn tải lại trang để xem đơn còn được giữ không.
        </p>
      ) : null}
    </div>
  );
}

function useCountdown(seconds: number): number {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const timer = setInterval(
      () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(timer);
  }, [seconds]);
  return left;
}

/** Đơn hết chờ (đã nhận tiền, hết hạn, bị hủy) thì sang trang đơn. */
function useOrderWatch(orderId: string) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      // Mất mạng thì coi như còn chờ, lát nữa hỏi lại.
      const waiting =
        document.hidden || (await isWaitingAction(orderId).catch(() => true));
      if (stopped) return;
      if (waiting) timer = setTimeout(check, POLL_MS);
      else router.replace(`/don-hang/${orderId}`);
    }
    timer = setTimeout(check, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orderId, router]);
}

export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Viền trắng 4 ô là mức tối thiểu để app ngân hàng nhận ra mã. */
const encodeQr = (text: string) => encode(text, { ecc: "M", border: 4 });

function QrImage({ text }: { text: string }) {
  const { data, size } = encodeQr(text);
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Mã QR chuyển khoản cho đơn này"
      shapeRendering="crispEdges"
      className={styles.qr}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

async function saveQr(text: string, content: string) {
  const { data, size } = encodeQr(text);
  const scale = Math.ceil(800 / size);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size * scale;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) context.fillRect(x * scale, y * scale, scale, scale);
    }),
  );

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `ma-qr-${content}.png`;
  link.click();
}
