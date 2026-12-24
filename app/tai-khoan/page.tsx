import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logoutAction } from "./actions";
import { getCurrentAccount, PASSWORD_RESET_MESSAGE, ROLE_LABELS } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import styles from "./auth.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tài khoản",
};

type AccountPageProps = {
  searchParams: Promise<{ loi?: string | string[]; "dat-lai"?: string | string[] }>;
};

export default async function AccountPage({ searchParams }: AccountPageProps) {
  const supabase = await createServerSupabaseClient();
  const account = await getCurrentAccount(supabase);

  if (!account) {
    redirect("/tai-khoan/dang-nhap");
  }

  const params = await searchParams;
  const errorCode = typeof params.loi === "string" ? params.loi : "";
  const resetDone = params["dat-lai"] === "1";

  return (
    <section className={styles.section} aria-labelledby="tieu-de-tai-khoan">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Tài khoản</p>
          <h1 id="tieu-de-tai-khoan" className={styles.title}>
            Tài khoản của bạn
          </h1>

          {resetDone ? (
            <p
              className={styles.alert + " " + styles.alertSuccess}
              role="status"
            >
              {PASSWORD_RESET_MESSAGE}
            </p>
          ) : null}

          {errorCode === "khong-co-quyen" ? (
            <p className={styles.alert + " " + styles.alertError} role="alert">
              Tài khoản của bạn không có quyền vào khu vực quản trị.
            </p>
          ) : null}

          <dl className={styles.infoList}>
            <div className={styles.infoRow}>
              <dt className={styles.infoLabel}>Email</dt>
              <dd className={styles.infoValue}>{account.email}</dd>
            </div>
            <div className={styles.infoRow}>
              <dt className={styles.infoLabel}>Vai trò</dt>
              <dd className={styles.infoValue}>{ROLE_LABELS[account.role]}</dd>
            </div>
          </dl>

          <form action={logoutAction} className={styles.inlineForm}>
            <button type="submit" className={styles.button}>
              Đăng xuất
            </button>
          </form>

          {account.role === "nhan_vien" || account.role === "chu_tiem" ? (
            <div className={styles.links}>
              <Link href="/admin" className={styles.link}>
                Vào trang quản trị
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
