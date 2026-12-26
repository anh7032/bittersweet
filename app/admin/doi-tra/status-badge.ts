import {
  returnStatusTone,
  type ReturnStatus,
  type ReturnStatusTone,
} from "@/lib/returns";
import styles from "./returns.module.css";

const TONE_CLASS: Record<ReturnStatusTone, string> = {
  pending: styles.statusPending,
  approved: styles.statusApproved,
  rejected: styles.statusRejected,
  received: styles.statusReceived,
  done: styles.statusDone,
};

export function returnStatusBadgeClass(status: ReturnStatus): string {
  return `${styles.statusBadge} ${TONE_CLASS[returnStatusTone(status)]}`;
}
