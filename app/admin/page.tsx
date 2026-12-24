import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/tai-khoan/actions";
import { getAdminAccess, ROLE_LABELS } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import styles from "@/app/tai-khoan/auth.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quản trị",
  robots: { index: false, follow: false },
};

// shortcut: trang quản trị tạm chỉ hiển thị thông tin, thay bằng khung quản trị ở T40.
export default async function AdminPage() {
  const supabase = await createServerSupabaseClient();
  const access = await getAdminAccess(supabase);

  if (!access.allowed) {
    if (access.reason === "unauthenticated") {
      redirect("/tai-khoan/dang-nhap?next=/admin");
    }
    redirect("/tai-khoan?loi=khong-co-quyen");
  }

  return (
    <section className={styles.section} aria-labelledby="tieu-de-quan-tri">
      <div className="container">
        <div className={styles.card}>
          <p className={styles.eyebrow}>Quản trị</p>
          <h1 id="tieu-de-quan-tri" className={styles.title}>
            Khu vực quản trị
          </h1>
          <p className={styles.description}>
            Trang tạm dành cho nhân viên và chủ tiệm. Các chức năng quản lý sẽ
            được bổ sung ở các bước sau.
          </p>

          <dl className={styles.infoList}>
            <div className={styles.infoRow}>
              <dt className={styles.infoLabel}>Email</dt>
              <dd className={styles.infoValue}>{access.user.email ?? ""}</dd>
            </div>
            <div className={styles.infoRow}>
              <dt className={styles.infoLabel}>Vai trò</dt>
              <dd className={styles.infoValue}>{ROLE_LABELS[access.role]}</dd>
            </div>
          </dl>

          <form action={logoutAction} className={styles.inlineForm}>
            <button type="submit" className={styles.button}>
              Đăng xuất
            </button>
          </form>

          <div className={styles.links}>
            <Link href="/tai-khoan" className={styles.link}>
              Về trang tài khoản
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
