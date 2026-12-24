import type { Metadata } from "next";
import { redirect } from "next/navigation";
import styles from "./kho.module.css";
import { WarehouseView } from "./warehouse-view";
import { requireAdminOrRedirect } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/auth";
import {
  loadWarehouse,
  parseWarehouseFilters,
  warehouseHref,
  type RawSearchParams,
} from "@/lib/stock";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kho",
  robots: { index: false, follow: false },
};

type AdminKhoPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function AdminKhoPage({
  searchParams,
}: AdminKhoPageProps) {
  const supabase = await createServerSupabaseClient();
  // Kiểm vai trò tại chính trang, không chỉ dựa vào layout.
  const access = await requireAdminOrRedirect(supabase, "/admin/kho");
  const filters = parseWarehouseFilters(await searchParams);
  const result = await loadWarehouse(
    supabase,
    createServiceSupabaseClient,
    filters,
  );

  if (
    !result.ok &&
    result.outOfRange &&
    (filters.page > 1 || filters.historyPage > 1)
  ) {
    redirect(warehouseHref(filters, { page: 1, historyPage: 1 }));
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <p className={styles.eyebrow}>Khu vực quản trị</p>
        <div className={styles.pageTitleRow}>
          <h1 className={styles.pageTitle}>Kho và lịch sử tồn</h1>
          <span className={styles.roleBadge}>{ROLE_LABELS[access.role]}</span>
        </div>
        <p className={styles.pageDesc}>
          Tìm biến thể để nhập hàng, kiểm kho thực tế trên kệ và xem vì sao tồn
          thay đổi. Tồn còn bán được không gồm phần đang giữ cho đơn.
        </p>
      </header>

      <WarehouseView result={result} filters={filters} />
    </>
  );
}
