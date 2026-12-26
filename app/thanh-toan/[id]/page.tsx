import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import styles from "../../dat-hang/checkout.module.css";
import { PaymentError, PaymentView } from "./payment-view";
import { loadOrderSummary } from "@/lib/orders";
import { getOrCreatePaymentLink, secondsUntil } from "@/lib/payos";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Thanh toán",
  robots: { index: false },
  // Link này mở được đơn, nên không gửi nó sang trang khác.
  referrer: "no-referrer",
};

export default async function PaymentPage({
  params,
}: PageProps<"/thanh-toan/[id]">) {
  const { id } = await params;
  const order = await loadOrderSummary(id);
  if (!order) notFound();
  if (order.status !== "cho_thanh_toan") redirect(`/don-hang/${id}`);

  const result = await getOrCreatePaymentLink(id);
  if (!result.ok && result.code === "not_payable") redirect(`/don-hang/${id}`);

  return (
    <section className={`container ${styles.section}`}>
      <h1 className={styles.title}>Thanh toán đơn {order.code}</h1>
      {result.ok ? (
        <PaymentView
          orderId={id}
          amount={result.link.amount}
          content={result.link.description}
          qrCode={result.link.qrCode}
          secondsLeft={secondsUntil(result.link.expiresAt)}
        />
      ) : (
        <PaymentError orderId={id} expired={result.code === "expired"} />
      )}
    </section>
  );
}
