import type { Metadata } from "next";
import Link from "next/link";
import { safeNextPath } from "@/lib/auth";
import { LoginForm } from "../_components/login-form";
import styles from "../auth.module.css";

export const metadata: Metadata = {
  title: "Đăng nhập",
};

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeNextPath(
    typeof params.next === "string" ? params.next : undefined,
    "/tai-khoan",
  );

  return (
    <section className={styles.section} aria-labelledby="tieu-de-dang-nhap">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Tài khoản</p>
          <h1 id="tieu-de-dang-nhap" className={styles.title}>
            Đăng nhập
          </h1>
          <p className={styles.description}>
            Đăng nhập để xem tài khoản và theo dõi đơn hàng của bạn.
          </p>

          <LoginForm next={next} />

          <div className={styles.links}>
            <Link href="/tai-khoan/dang-ky" className={styles.link}>
              Chưa có tài khoản? Đăng ký
            </Link>
            <Link href="/tai-khoan/quen-mat-khau" className={styles.link}>
              Quên mật khẩu?
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
