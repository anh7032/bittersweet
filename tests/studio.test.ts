import { describe, expect, it } from "vitest";
import { KINDS, LONGEST_TAKE, trimTake, type Hit } from "@/app/cong-cu/phong-thu-am/pads";

const hit = (at: number): Hit => ({ at, kind: "phim", index: 0, octave: 0 });

describe("phòng thử âm", () => {
  it("mỗi phím có một chữ riêng trên bàn phím", () => {
    for (const { pads } of Object.values(KINDS)) {
      const codes = pads.map((pad) => pad.code);
      expect(new Set(codes).size).toBe(pads.length);
      expect(codes.every((code) => /^Key[A-Z]$/.test(code))).toBe(true);
    }
    expect(KINDS.phim.pads.filter((pad) => pad.black)).toHaveLength(5);
  });

  it("đoạn thu bỏ khoảng lặng đầu và phần quá một phút", () => {
    expect(trimTake([])).toEqual([]);
    expect(
      trimTake([hit(5000), hit(5400), hit(5000 + LONGEST_TAKE + 1)]).map((item) => item.at),
    ).toEqual([0, 400]);
  });
});
