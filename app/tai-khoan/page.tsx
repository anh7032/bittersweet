import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileForm } from "./_components/profile-form";
import { logoutAction } from "./actions";
import { formatVietnamDateTime, ORDER_STATUS_LABELS } from "@/lib/admin";
import { getCurrentAccount, PASSWORD_RESET_MESSAGE, ROLE_LABELS } from "@/lib/auth";
import { formatVnd } from "@/lib/money";
import { loadMyOrders } from "@/lib/orders";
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

  const orders = await loadMyOrders(supabase);
  const params = await searchParams;
  const errorCode = typeof params.loi === "string" ? params.loi : "";
  const resetDone = params["dat-lai"] === "1";

  return (
    <section className={styles.section} aria-labelledby="tieu-de-tai-khoan">
      <div className="container">
        <div className={styles.card + " " + styles.cardWide}>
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

          <section className={styles.block} aria-labelledby="don-cua-toi">
            <h2 id="don-cua-toi" className={styles.heading}>
              Đơn của tôi
            </h2>
            {orders.length === 0 ? (
              <p className={styles.hint}>
                Chưa có đơn nào đặt bằng tài khoản này. Đơn đặt lúc chưa đăng
                nhập thì xem ở <Link href="/tra-cuu">Tra cứu đơn</Link>.
              </p>
            ) : (
              <ul className={styles.orders}>
                {orders.map((order) => (
                  <li key={order.id}>
                    <Link href={`/don-hang/${order.id}`} className={styles.order}>
                      <strong>{order.code}</strong>
                      <span className="price">{formatVnd(order.total)}</span>
                      <span className={styles.hint}>
                        {formatVietnamDateTime(order.created_at)}
                      </span>
                      <span className={styles.hint}>
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.block} aria-labelledby="thong-tin-nhan">
            <h2 id="thong-tin-nhan" className={styles.heading}>
              Thông tin nhận hàng
            </h2>
            <p className={styles.hint}>Điền sẵn vào form mỗi khi bạn đặt hàng.</p>
            <ProfileForm
              name={account.name}
              phone={account.phone}
              address={account.address}
            />
          </section>

          <form action={logoutAction} className={styles.inlineForm}>
            <button type="submit" className={styles.link}>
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
