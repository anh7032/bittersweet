import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminNav } from "./admin-nav";
import styles from "./admin.module.css";
import { logoutAction } from "@/app/tai-khoan/actions";
import { getAdminDisplayName, requireAdminOrRedirect } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quản trị",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const supabase = await createServerSupabaseClient();
  const access = await requireAdminOrRedirect(supabase);
  const displayName = getAdminDisplayName(access.user);

  return (
    <section className={styles.shell} aria-label="Khung quản trị">
      <div className={`container ${styles.layout}`}>
        <aside className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <p className={styles.eyebrow}>Khu vực quản trị</p>
            <p className={styles.brandTitle}>Bittersweet</p>
          </div>

          <AdminNav />

          <div className={styles.accountBox}>
            <div className={styles.accountMeta}>
              <span className={styles.eyebrow}>Đang đăng nhập</span>
              <span className={styles.accountName}>{displayName}</span>
              <span className={styles.roleBadge}>
                {ROLE_LABELS[access.role]}
              </span>
            </div>

            <form action={logoutAction}>
              <button type="submit" className={styles.logoutButton}>
                Đăng xuất
              </button>
            </form>

            <Link href="/" className={styles.storeLink}>
              ← Về cửa hàng
            </Link>
          </div>
        </aside>

        <div className={styles.content}>{children}</div>
      </div>
    </section>
  );
}
