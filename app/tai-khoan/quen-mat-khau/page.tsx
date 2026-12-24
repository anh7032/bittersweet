import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "../_components/forgot-password-form";
import styles from "../auth.module.css";

export const metadata: Metadata = {
  title: "Quên mật khẩu",
};

type ForgotPasswordPageProps = {
  searchParams: Promise<{ loi?: string | string[] }>;
};

export default async function ForgotPasswordPage({
  searchParams,
}: ForgotPasswordPageProps) {
  const params = await searchParams;
  const errorCode = typeof params.loi === "string" ? params.loi : "";

  let linkMessage = "";
  if (errorCode === "het-han") {
    linkMessage =
      "Liên kết đặt lại mật khẩu đã hết hạn hoặc không còn dùng được. Hãy yêu cầu liên kết mới.";
  } else if (errorCode === "can-lien-ket") {
    linkMessage =
      "Hãy mở liên kết trong email đặt lại mật khẩu, hoặc yêu cầu một liên kết mới.";
  }

  return (
    <section className={styles.section} aria-labelledby="tieu-de-quen-mat-khau">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Tài khoản</p>
          <h1 id="tieu-de-quen-mat-khau" className={styles.title}>
            Quên mật khẩu
          </h1>
          <p className={styles.description}>
            Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết để bạn đặt lại mật
            khẩu.
          </p>

          {linkMessage ? (
            <p className={styles.alert + " " + styles.alertError} role="alert">
              {linkMessage}
            </p>
          ) : null}

          <ForgotPasswordForm />

          <div className={styles.links}>
            <Link href="/tai-khoan/dang-nhap" className={styles.link}>
              Quay lại đăng nhập
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
