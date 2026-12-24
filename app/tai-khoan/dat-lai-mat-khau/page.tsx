import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResetPasswordForm } from "../_components/reset-password-form";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import styles from "../auth.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu",
};

export default async function ResetPasswordPage() {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    redirect("/tai-khoan/quen-mat-khau?loi=can-lien-ket");
  }

  return (
    <section className={styles.section} aria-labelledby="tieu-de-dat-lai">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Tài khoản</p>
          <h1 id="tieu-de-dat-lai" className={styles.title}>
            Đặt lại mật khẩu
          </h1>
          <p className={styles.description}>
            Nhập mật khẩu mới cho tài khoản của bạn. Sau khi lưu, hãy dùng mật
            khẩu này cho lần đăng nhập sau.
          </p>

          <ResetPasswordForm />
        </div>
      </div>
    </section>
  );
}
