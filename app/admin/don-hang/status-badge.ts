import adminStyles from "../admin.module.css";
import styles from "./orders.module.css";
import { orderStatusTone, type OrderStatus } from "@/lib/order-status";

export function orderStatusBadgeClass(status: OrderStatus): string {
  switch (orderStatusTone(status)) {
    case "urgent":
      return `${adminStyles.statusBadge} ${adminStyles.statusUrgent}`;
    case "confirmed":
      return `${adminStyles.statusBadge} ${adminStyles.statusConfirmed}`;
    case "packing":
      return `${adminStyles.statusBadge} ${adminStyles.statusPacking}`;
    case "delivering":
      return `${adminStyles.statusBadge} ${styles.statusDelivering}`;
    case "done":
      return `${adminStyles.statusBadge} ${styles.statusDone}`;
    default:
      return `${adminStyles.statusBadge} ${adminStyles.statusWaiting}`;
  }
}
