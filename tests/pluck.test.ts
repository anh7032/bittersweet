import { describe, expect, it } from "vitest";
import { chordNotes, noteToHz, pluckSamples, THIRD_STRING } from "@/lib/pluck";

describe("dây đàn trang chủ", () => {
  it("buồn và vui chỉ khác nhau một dây, lệch nửa cung", () => {
    const sad = chordNotes("buon");
    const diff = chordNotes("vui").map((note, i) => note - sad[i]);
    expect(diff).toEqual([0, 1, 2, 3, 4, 5].map((i) => (i === THIRD_STRING ? 1 : 0)));
    expect(noteToHz(69)).toBe(440);
  });

  it("tiếng gảy nhỏ dần rồi tắt hẳn, không vượt ngưỡng loa", () => {
    const samples = pluckSamples(220, 8000);
    const loudness = (from: number) =>
      samples.slice(from, from + 800).reduce((sum, s) => sum + s * s, 0);
    expect(samples.every((s) => Math.abs(s) <= 1)).toBe(true);
    expect(loudness(samples.length - 900)).toBeLessThan(loudness(0) / 100);
    expect(samples.at(-1)).toBeCloseTo(0);
  });
});
