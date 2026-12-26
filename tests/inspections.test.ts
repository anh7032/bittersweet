import { describe, expect, it } from "vitest";
import {
  defaultInspectionKind,
  INSPECTION_TEMPLATES,
  parseInspection,
  type InspectionKind,
} from "@/lib/inspections";

const fill = (kind: InspectionKind, answer = "dat") =>
  Object.fromEntries(
    INSPECTION_TEMPLATES[kind].map(({ key, unit }) => [key, unit ? "2.5" : answer]),
  );
const values = { kind: "day", answers: fill("day"), note: "", inspectorName: " Minh " };

describe("phiếu kiểm nhạc cụ", () => {
  it("chọn mẫu theo danh mục, còn lại dùng mẫu đàn dây", () => {
    expect(
      ["phim", "trong-go", "ken-sao", "violin-day-keo", undefined].map(defaultInspectionKind),
    ).toEqual(["phim", "trong", "ken_sao", "day", "day"]);
  });

  it("chép tên mục kiểm và kết quả vào phiếu", () => {
    const result = parseInspection(values);
    expect(result).toMatchObject({ ok: true, data: { note: null, inspectorName: "Minh" } });
    if (!result.ok) return;
    expect(result.data.results).toHaveLength(INSPECTION_TEMPLATES.day.length);
    expect(result.data.results[0]).toEqual({
      label: "Độ cao dây mảnh nhất ở giữa cần",
      value: "2,5 mm",
      attention: false,
    });
  });

  it("số đo để trống thì bỏ qua, gõ sai thì báo; mục đánh giá phải trả lời hết", () => {
    const blank = parseInspection({ ...values, answers: { ...values.answers, "day-manh": "" } });
    expect(blank.ok && blank.data.results[0].label).toContain("dày nhất");
    expect(
      parseInspection({
        ...values,
        answers: { ...values.answers, "day-manh": "cao", can: "toString" },
        inspectorName: " ",
      }),
    ).toMatchObject({
      ok: false,
      fieldErrors: {
        "day-manh": expect.any(String),
        can: expect.any(String),
        inspectorName: expect.any(String),
      },
    });
  });

  it("có mục cần lưu ý thì bắt buộc ghi rõ; mẫu lạ bị từ chối", () => {
    const attention = { ...values, answers: { ...values.answers, than: "luu_y" } };
    expect(parseInspection(attention)).toMatchObject({ ok: false, fieldErrors: { note: expect.any(String) } });
    expect(parseInspection({ ...attention, note: "Xước nhỏ" }).ok).toBe(true);
    expect(parseInspection({ ...values, kind: "constructor" })).toMatchObject({ ok: false });
  });
});
