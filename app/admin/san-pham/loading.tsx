import adminStyles from "../admin.module.css";

export default function AdminProductsLoading() {
  return (
    <div className={adminStyles.stateCard} role="status" aria-live="polite">
      <p className={adminStyles.stateTitle}>Đang tải danh sách sản phẩm…</p>
      <p className={adminStyles.stateText}>Vui lòng đợi trong giây lát.</p>
    </div>
  );
}
