import { describe, expect, it } from "vitest";
import { detectPitch, hzToNote, nearestTarget, noteName, TUNINGS } from "@/lib/pitch";
import { noteToHz, pluckSamples } from "@/lib/pluck";

const RATE = 48000;

/** Tiếng có nhiều bồi âm, bồi âm hai to hơn âm gốc như dây đàn trầm thật. */
function tone(hz: number, noise = 0): Float32Array {
  let seed = 7;
  return Float32Array.from({ length: 4096 }, (_, i) => {
    const t = (2 * Math.PI * hz * i) / RATE;
    seed = (seed * 16807) % 2147483647;
    return (
      0.1 * (0.5 * Math.sin(t) + 0.8 * Math.sin(2 * t + 1) + 0.4 * Math.sin(3 * t + 2)) +
      noise * (seed / 2147483647 - 0.5)
    );
  });
}
const cents = (hz: number, wanted: number) => 1200 * Math.log2(hz / wanted);

describe("đo cao độ", () => {
  it("sai dưới 3 cent từ 41 tới 1.000 Hz", () => {
    for (let hz = 41; hz <= 1000; hz *= 1.037) {
      expect(Math.abs(cents(detectPitch(tone(hz), RATE)!, hz)), `${hz} Hz`).toBeLessThan(3);
    }
  });

  it("nhận đúng mọi dây buông, kể cả khi có tiếng ồn", () => {
    for (const { strings } of Object.values(TUNINGS)) {
      for (const string of strings) {
        const hz = detectPitch(tone(noteToHz(string), 0.02), RATE)!;
        expect(nearestTarget(hzToNote(hz), strings)).toBe(string);
      }
    }
  });

  it("nghe được tiếng dây gảy", () => {
    const pluck = pluckSamples(noteToHz(45), RATE).slice(9600, 9600 + 4096);
    expect(Math.round(hzToNote(detectPitch(pluck, RATE)!))).toBe(45);
  });

  it("im lặng hoặc tiếng ồn thì không đoán bừa", () => {
    expect(detectPitch(new Float32Array(4096), RATE)).toBeNull();
    expect(detectPitch(tone(0, 0.2), RATE)).toBeNull();
  });

  it("đọc đúng tên nốt", () => {
    expect(noteName(69)).toEqual({ name: "La", letter: "A4" });
    expect(noteName(61)).toEqual({ name: "Đô thăng", letter: "C#4" });
  });
});
