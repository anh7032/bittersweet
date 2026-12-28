import type { ReactNode } from "react";
import { ToolNav } from "./tool-nav";
import styles from "./tool.module.css";

export default function ToolsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.stage}>
      <div className={`container ${styles.inner}`}>
        <ToolNav />
        {children}
      </div>
    </div>
  );
}
