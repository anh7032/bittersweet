import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import adminStyles from "../../admin.module.css";
import styles from "../../doi-tra/returns.module.css";
import { InspectionForm } from "../inspection-form";
import { getAdminDisplayName, requireAdminOrRedirect } from "@/lib/admin";
import {
  INSPECTION_CLOSED_ERROR,
  loadInspectionSubject,
} from "@/lib/inspection-service";
import { defaultInspectionKind } from "@/lib/inspections";
import {
  createServerSupabaseClient,
  createServiceSupabaseClient,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lập phiếu kiểm — Quản trị",
  robots: { index: false, follow: false },
};

export default async function NewInspectionPage({
  searchParams,
}: PageProps<"/admin/phieu-kiem/moi">) {
  const supabase = await createServerSupabaseClient();
  const { user } = await requireAdminOrRedirect(supabase, "/admin/phieu-kiem");
  const subject = await loadInspectionSubject(
    supabase,
    createServiceSupabaseClient,
    (await searchParams).mon,
  );
  if (!subject) notFound();

  const displayName = getAdminDisplayName(user);

  return (
    <div className={styles.page}>
      <header className={adminStyles.pageHeader}>
        <Link
          href={`/admin/don-hang/${subject.orderId}`}
          className={styles.textLink}
        >
          ← Đơn {subject.orderCode}
        </Link>
        <h1 className={adminStyles.pageTitle}>Lập phiếu kiểm</h1>
        <p className={adminStyles.pageDesc}>
          {subject.productName}, {subject.variantName}
          {subject.serial ? ` · Số seri ${subject.serial}` : ""}
        </p>
      </header>

      {subject.open ? (
        <InspectionForm
          orderItemId={subject.orderItemId}
          defaultKind={defaultInspectionKind(subject.categorySlug)}
          // Tài khoản chưa có tên thì để trống, không đưa email lên phiếu công khai.
          defaultName={displayName.includes("@") ? "" : displayName}
        />
      ) : (
        <p className={adminStyles.stateCard} role="alert">
          {INSPECTION_CLOSED_ERROR}
        </p>
      )}
    </div>
  );
}
