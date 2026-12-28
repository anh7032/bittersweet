import type { Metadata } from "next";
import { CheckoutView } from "./checkout-view";
import styles from "./checkout.module.css";
import { getCurrentAccount } from "@/lib/auth";
import { isEmailConfigured } from "@/lib/email";
import { isPayosConfigured } from "@/lib/payos";
import { DEMO_ORDERS } from "@/lib/shop";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Đặt hàng",
  robots: { index: false },
};

export default async function CheckoutPage() {
  const account = await getCurrentAccount(await createServerSupabaseClient());
  const isStaff = account !== null && account.role !== "khach";

  return (
    <section className={`container ${styles.section}`}>
      <h1 className={styles.title}>Đặt hàng</h1>
      <CheckoutView
        isStaff={isStaff}
        canOrderSamples={DEMO_ORDERS || isStaff}
        canTransfer={isPayosConfigured()}
        canEmail={isEmailConfigured()}
        defaults={account ?? undefined}
      />
    </section>
  );
}
