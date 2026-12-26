import type { Metadata } from "next";
import Link from "next/link";
import adminStyles from "../admin.module.css";
import styles from "../doi-tra/returns.module.css";
import { formatVietnamDateTime, requireAdminOrRedirect } from "@/lib/admin";
import { listInspections } from "@/lib/inspection-service";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Phiếu kiểm — Quản trị",
  robots: { index: false, follow: false },
};

export default async function AdminInspectionsPage() {
  const supabase = await createServerSupabaseClient();
  await requireAdminOrRedirect(supabase, "/admin/phieu-kiem");
  const sheets = await listInspections(supabase, createServiceSupabaseClient);

  return (
    <div className={styles.page}>
      <header className={adminStyles.pageHeader}>
        <p className={adminStyles.eyebrow}>Khu vực quản trị</p>
        <h1 className={adminStyles.pageTitle}>Phiếu kiểm nhạc cụ</h1>
        <p className={adminStyles.pageDesc}>
          Mở đơn đã xác nhận hoặc đang đóng gói trong{" "}
          <Link href="/admin/don-hang" className={styles.textLink}>
            Đơn hàng
          </Link>
          , bấm “Lập phiếu kiểm” ở từng món, rồi in mã QR dán lên hộp.
        </p>
      </header>

      {sheets.length === 0 ? (
        <div className={adminStyles.stateCard}>
          <p className={adminStyles.stateTitle}>Chưa có phiếu kiểm nào</p>
        </div>
      ) : (
        <ul className={styles.itemsList} aria-label="Phiếu kiểm mới nhất">
          {sheets.map((sheet) => (
            <li key={sheet.id} className={styles.itemRow}>
              <p className={styles.itemName}>
                <Link
                  href={`/admin/phieu-kiem/${sheet.id}`}
                  className={styles.textLink}
                >
                  {sheet.productName}, {sheet.variantName}
                </Link>
              </p>
              <p className={styles.itemMeta}>
                Đơn {sheet.orderCode} · {sheet.inspectorName} ·{" "}
                {formatVietnamDateTime(sheet.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
