import { describe, expect, it } from "vitest";
import { pulseStep, pulseTime, retime, tapTempo, type Clock } from "@/lib/metronome";

describe("máy đếm nhịp", () => {
  it("không trôi nhịp sau 5 phút", () => {
    const clock: Clock = { anchor: 2, count: 0, step: pulseStep(137, 3) };
    while (clock.count < 137 * 3 * 5) clock.count += 1;
    expect(Math.abs(pulseTime(clock) - 302)).toBeLessThan(0.005);
  });

  it("đổi tốc độ giữa chừng vẫn giữ giờ của tiếng gõ kế tiếp", () => {
    const before: Clock = { anchor: 1, count: 7, step: 0.5 };
    const after = retime(before, 0.25);
    expect(pulseTime(after)).toBe(pulseTime(before));
    expect(pulseTime({ ...after, count: 1 }) - pulseTime(after)).toBe(0.25);
  });

  it("gõ tay ra đúng tốc độ, bỏ lượt gõ cũ, giữ trong khoảng cho phép", () => {
    expect(tapTempo([0])).toBeNull();
    expect(tapTempo([0, 500, 1000])).toBe(120);
    expect(tapTempo([0, 500, 9000, 10000])).toBe(60);
    expect(tapTempo([0, 500, 9000])).toBeNull();
    expect(tapTempo([0, 50, 100])).toBe(240);
  });
});
