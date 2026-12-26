import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import adminStyles from "../../admin.module.css";
import form from "../../san-pham/products.module.css";
import styles from "../inspections.module.css";
import { SheetControls } from "./sheet-controls";
import { QrImage } from "@/components/qr-image";
import { formatVietnamDateTime, requireAdminOrRedirect } from "@/lib/admin";
import { getSiteUrl } from "@/lib/auth";
import { listInspections } from "@/lib/inspection-service";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "In mã phiếu kiểm — Quản trị",
  robots: { index: false, follow: false },
};

export default async function AdminInspectionPage({
  params,
}: PageProps<"/admin/phieu-kiem/[id]">) {
  const supabase = await createServerSupabaseClient();
  await requireAdminOrRedirect(supabase, "/admin/phieu-kiem");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [sheet] = await listInspections(supabase, createServiceSupabaseClient, {
    id,
  });
  if (!sheet) notFound();

  const path = `/phieu-kiem/${sheet.id}`;
  const url = `${getSiteUrl()}${path}`;

  return (
    <div className={form.stack}>
      <header className={adminStyles.pageHeader}>
        <Link
          href={`/admin/don-hang/${sheet.orderId}`}
          className={form.textLink}
        >
          ← Đơn {sheet.orderCode}
        </Link>
        <h1 className={adminStyles.pageTitle}>Phiếu kiểm đã lưu</h1>
        <p className={adminStyles.pageDesc}>
          {sheet.inspectorName} kiểm lúc {formatVietnamDateTime(sheet.createdAt)}.
          In tem này dán lên hộp, khách quét là xem được phiếu.{" "}
          <Link href={path} className={form.textLink}>
            Xem phiếu như khách
          </Link>
        </p>
      </header>

      <div className={styles.label}>
        <QrImage
          text={url}
          label="Mã QR mở phiếu kiểm"
          className={styles.qr}
        />
        <div>
          <p>
            <strong>
              {sheet.productName}, {sheet.variantName}
            </strong>
          </p>
          <p>Bittersweet đã kiểm món này trước khi giao. Quét mã để xem phiếu.</p>
        </div>
      </div>

      <p className={`${form.hint} ${styles.link}`}>Mã mở trang: {url}</p>

      <SheetControls id={sheet.id} />
    </div>
  );
}
