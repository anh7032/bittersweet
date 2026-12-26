import { z } from "zod";

/** Mẫu kiểm và cách đọc form, dùng chung cho form quản trị và server. */
export const INSPECTION_KINDS = {
  day: "Đàn dây",
  phim: "Đàn phím",
  trong: "Trống, gõ",
  ken_sao: "Kèn, sáo",
} as const;
export type InspectionKind = keyof typeof INSPECTION_KINDS;

export const CHECK_ANSWERS = {
  dat: "Đạt",
  luu_y: "Cần lưu ý",
  khong_co: "Không có phần này",
} as const;

type Item = {
  key: string;
  label: string;
  /** Có đơn vị là mục đo bằng số, không có là mục đánh giá. */
  unit?: string;
};

export const INSPECTION_TEMPLATES: Record<InspectionKind, Item[]> = {
  day: [
    { key: "day-manh", label: "Độ cao dây mảnh nhất ở giữa cần", unit: "mm" },
    { key: "day-day", label: "Độ cao dây dày nhất ở giữa cần", unit: "mm" },
    { key: "can", label: "Cần đàn thẳng, không vênh" },
    { key: "not", label: "Các nốt không rè, không tịt" },
    { key: "khoa", label: "Khóa lên dây giữ được cao độ" },
    { key: "than", label: "Thân đàn không nứt, không hở keo" },
    { key: "dien", label: "Jack cắm, pickup, núm chỉnh" },
  ],
  phim: [
    { key: "so-phim", label: "Số phím đã thử", unit: "phím" },
    { key: "phim", label: "Mọi phím đều kêu và nảy đều" },
    { key: "cao-do", label: "Cao độ đúng, không lệch giữa các phím" },
    { key: "pedal", label: "Bàn đạp" },
    { key: "dien", label: "Nguồn, loa, cổng cắm" },
    { key: "than", label: "Thân đàn không nứt, không cong" },
  ],
  trong: [
    { key: "mat", label: "Mặt trống không rách, không lõm" },
    { key: "tieng", label: "Tiếng đều khắp mặt trống" },
    { key: "khung", label: "Khung, thân tròn, không nứt" },
    { key: "oc", label: "Ốc siết, chân, giá đỡ chắc" },
    { key: "phu-kien", label: "Dùi, cymbal, pedal đi kèm" },
  ],
  ken_sao: [
    { key: "lech", label: "Cao độ lệch nhiều nhất", unit: "cent" },
    { key: "hoi", label: "Kín hơi, nốt nào cũng lên tiếng" },
    { key: "nut", label: "Nút bấm, van, lỗ bấm" },
    { key: "than", label: "Thân không nứt, không móp" },
    { key: "ve-sinh", label: "Đã vệ sinh đầu thổi" },
  ],
};

/** Mẫu gợi ý theo danh mục; nhân viên vẫn đổi được. */
export function defaultInspectionKind(categorySlug?: string): InspectionKind {
  if (categorySlug === "phim") return "phim";
  if (categorySlug === "trong-go") return "trong";
  if (categorySlug === "ken-sao") return "ken_sao";
  return "day";
}

export const inspectionResultsSchema = z.array(
  z.object({ label: z.string(), value: z.string(), attention: z.boolean() }),
);
export type InspectionResults = z.infer<typeof inspectionResultsSchema>;

export type InspectionValues = {
  kind: string;
  /** Câu trả lời theo mã mục kiểm. */
  answers: Record<string, string>;
  note: string;
  inspectorName: string;
};

export type InspectionFormState = {
  status: "idle" | "error";
  message?: string;
  /** Khóa là mã mục kiểm, hoặc note, inspectorName, photos. */
  fieldErrors?: Record<string, string>;
};

export const INSPECTION_MAX_PHOTOS = 3;
export const INSPECTION_MAX_PHOTO_BYTES = 4 * 1024 * 1024;

export type ParsedInspection = {
  kind: InspectionKind;
  results: InspectionResults;
  note: string | null;
  inspectorName: string;
};

export function parseInspection(
  values: InspectionValues,
):
  | { ok: true; data: ParsedInspection }
  | { ok: false; fieldErrors: Record<string, string> } {
  if (!Object.hasOwn(INSPECTION_TEMPLATES, values.kind)) {
    return { ok: false, fieldErrors: { kind: "Chọn mẫu kiểm." } };
  }
  const kind = values.kind as InspectionKind;
  const fieldErrors: Record<string, string> = {};
  const results: InspectionResults = [];

  for (const { key, label, unit } of INSPECTION_TEMPLATES[kind]) {
    const answer = (values.answers[key] ?? "").trim();
    if (unit) {
      if (answer === "") continue;
      if (!/^\d{1,4}([.,]\d{1,2})?$/.test(answer)) {
        fieldErrors[key] = `Nhập số ${unit}, ví dụ 2,5. Không đo thì để trống.`;
        continue;
      }
      results.push({
        label,
        value: `${answer.replace(".", ",")} ${unit}`,
        attention: false,
      });
    } else if (Object.hasOwn(CHECK_ANSWERS, answer)) {
      results.push({
        label,
        value: CHECK_ANSWERS[answer as keyof typeof CHECK_ANSWERS],
        attention: answer === "luu_y",
      });
    } else {
      fieldErrors[key] = "Chọn kết quả cho mục này.";
    }
  }

  const note = values.note.trim();
  if (note.length > 2000) {
    fieldErrors.note = "Ghi chú tối đa 2.000 ký tự.";
  } else if (!note && results.some(({ attention }) => attention)) {
    fieldErrors.note = "Có mục cần lưu ý thì ghi rõ cho khách biết là gì.";
  }
  const inspectorName = values.inspectorName.trim();
  if (inspectorName.length < 1 || inspectorName.length > 80) {
    fieldErrors.inspectorName = "Nhập tên người kiểm, tối đa 80 ký tự.";
  }

  return Object.keys(fieldErrors).length > 0
    ? { ok: false, fieldErrors }
    : { ok: true, data: { kind, results, note: note || null, inspectorName } };
}
