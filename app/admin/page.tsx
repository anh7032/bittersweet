import type { Metadata } from "next";
import styles from "./admin.module.css";
import { AdminOrdersView } from "./orders-view";
import { loadPendingOrders, requireAdminOrRedirect } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/auth";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quản trị",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ dựa vào layout.
  const access = await requireAdminOrRedirect(supabase);
  const result = await loadPendingOrders(supabase, createServiceSupabaseClient);

  return (
    <>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Khu vực quản trị</p>
        <div className={styles.pageTitleRow}>
          <h1 className={styles.pageTitle}>Đơn cần xử lý</h1>
          <span className={styles.roleBadge}>{ROLE_LABELS[access.role]}</span>
        </div>
        <p className={styles.pageDesc}>
          Danh sách đơn đang ở trạng thái cần xử lý, đã xác nhận, đang đóng gói
          hoặc chờ thanh toán. Đơn cần xử lý được đưa lên đầu.
        </p>
      </header>

      <AdminOrdersView initialResult={result} />
    </>
  );
}
