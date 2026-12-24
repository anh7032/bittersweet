import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "../_components/register-form";
import styles from "../auth.module.css";

export const metadata: Metadata = {
  title: "Đăng ký",
};

export default function RegisterPage() {
  return (
    <section className={styles.section} aria-labelledby="tieu-de-dang-ky">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Tài khoản</p>
          <h1 id="tieu-de-dang-ky" className={styles.title}>
            Đăng ký
          </h1>
          <p className={styles.description}>
            Tạo tài khoản để mua sắm và theo dõi đơn hàng ở Bittersweet.
          </p>

          <RegisterForm />

          <div className={styles.links}>
            <Link href="/tai-khoan/dang-nhap" className={styles.link}>
              Đã có tài khoản? Đăng nhập
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
