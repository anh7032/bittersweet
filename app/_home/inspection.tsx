"use client";

import { useState } from "react";
import styles from "./inspection.module.css";
import { INSPECTION_TEMPLATES, type InspectionKind } from "@/lib/inspections";

const TABS: { kind: InspectionKind; label: string }[] = [
  { kind: "day", label: "Đàn dây" },
  { kind: "phim", label: "Phím" },
  { kind: "trong", label: "Trống" },
  { kind: "ken_sao", label: "Kèn, sáo" },
];

// Số minh họa cho phiếu mẫu, không phải kết quả đo của món nào.
const SAMPLE_VALUES: Record<string, string> = {
  "day-manh": "1,8",
  "day-day": "2,4",
  "so-phim": "88",
  lech: "6",
};

export function InspectionSheet() {
  const [kind, setKind] = useState<InspectionKind>("day");

  return (
    <div className={styles.desk}>
      <div role="group" aria-label="Chọn loại nhạc cụ" className={styles.tabs}>
        {TABS.map((tab) => (
          <button
            key={tab.kind}
            type="button"
            aria-pressed={kind === tab.kind}
            onClick={() => setKind(tab.kind)}
            className={styles.tab}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className={styles.sheet} aria-live="polite">
        <div className={styles.head}>
          <h3 className={styles.sheetTitle}>Phiếu kiểm nhạc cụ</h3>
          <span className={styles.stamp}>Phiếu mẫu</span>
        </div>
        <dl key={kind} className={styles.rows}>
          {INSPECTION_TEMPLATES[kind].map((item, index) => (
            <div
              key={item.key}
              className={styles.row}
              style={{ animationDelay: `${index * 90}ms` }}
            >
              <dt>{item.label}</dt>
              <dd>
                {item.unit ? (
                  <span className="price">
                    {SAMPLE_VALUES[item.key]} {item.unit}
                  </span>
                ) : (
                  <>
                    <svg
                      viewBox="0 0 20 20"
                      width="20"
                      height="20"
                      aria-hidden="true"
                      className={styles.tick}
                      style={{ animationDelay: `${index * 90 + 220}ms` }}
                    >
                      <path d="M3.5 10.5l4.2 4.3L16.5 5" />
                    </svg>
                    Đạt
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className={styles.foot}>
          Số liệu minh họa. Phiếu thật có ảnh, ngày kiểm và tên người kiểm.
        </p>
      </div>
    </div>
  );
}
