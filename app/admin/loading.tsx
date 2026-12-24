import styles from "./admin.module.css";

export default function AdminLoading() {
  return (
    <div className={styles.stateCard} role="status" aria-live="polite">
      <p className={styles.stateTitle}>Đang tải đơn cần xử lý…</p>
      <p className={styles.stateText}>Vui lòng đợi trong giây lát.</p>
    </div>
  );
}
