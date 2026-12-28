/** Tên nốt theo cách gọi quen ở Việt Nam, kèm chữ cái in trên máy lên dây. */
const NOTES = [
  ["Đô", "C"], ["Đô thăng", "C#"], ["Rê", "D"], ["Rê thăng", "D#"], ["Mi", "E"],
  ["Fa", "F"], ["Fa thăng", "F#"], ["Sol", "G"], ["Sol thăng", "G#"], ["La", "A"],
  ["La thăng", "A#"], ["Si", "B"],
] as const;

export function noteName(note: number): { name: string; letter: string } {
  const [name, letter] = NOTES[((note % 12) + 12) % 12];
  return { name, letter: `${letter}${Math.floor(note / 12) - 1}` };
}

export function hzToNote(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}

/** Số nốt MIDI của dây buông, theo thứ tự nhìn từ dây trầm (ukulele: dây số 4 trước). */
export const TUNINGS = {
  guitar: { label: "Guitar", strings: [40, 45, 50, 55, 59, 64] },
  bass: { label: "Guitar bass", strings: [28, 33, 38, 43] },
  ukulele: { label: "Ukulele", strings: [67, 60, 64, 69] },
  violin: { label: "Violin", strings: [55, 62, 69, 76] },
} as const;
export type Tuning = keyof typeof TUNINGS;

/** Nốt đích: dây gần nhất của nhạc cụ, hoặc nốt gần nhất khi không chọn nhạc cụ. */
export function nearestTarget(note: number, strings?: readonly number[]): number {
  if (!strings) return Math.round(note);
  return strings.reduce((best, item) =>
    Math.abs(item - note) < Math.abs(best - note) ? item : best,
  );
}

const LOWEST_HZ = 38;
const HIGHEST_HZ = 1400;
const SILENCE = 0.004;

/**
 * Cao độ của một đoạn tiếng, theo phương pháp McLeod: đoạn tiếng giống chính nó nhất
 * sau bao nhiêu mẫu thì đó là một chu kỳ. Trả null khi quá nhỏ hoặc không phải một nốt.
 */
export function detectPitch(samples: Float32Array, sampleRate: number): number | null {
  const size = samples.length;
  let mean = 0;
  for (let i = 0; i < size; i += 1) mean += samples[i] / size;
  let energy = 0;
  for (let i = 0; i < size; i += 1) energy += (samples[i] - mean) ** 2;
  if (Math.sqrt(energy / size) < SILENCE) return null;

  const maxLag = Math.min(Math.floor(sampleRate / LOWEST_HZ), size >> 1);
  const minLag = Math.floor(sampleRate / HIGHEST_HZ);
  const likeness = new Float32Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag += 1) {
    let match = 0;
    let power = 0;
    for (let i = 0; i < size - lag; i += 1) {
      const a = samples[i] - mean;
      const b = samples[i + lag] - mean;
      match += a * b;
      power += a * a + b * b;
    }
    likeness[lag] = power > 0 ? (2 * match) / power : 0;
  }

  // Đỉnh cao nhất của mỗi đoạn dương, bỏ đoạn đầu vì lệch 0 mẫu luôn giống nhất.
  const peaks: number[] = [];
  let lag = 1;
  while (lag < maxLag && likeness[lag] > 0) lag += 1;
  while (lag < maxLag) {
    while (lag < maxLag && likeness[lag] <= 0) lag += 1;
    let top = lag;
    while (lag < maxLag && likeness[lag] > 0) {
      if (likeness[lag] > likeness[top]) top = lag;
      lag += 1;
    }
    if (top >= minLag && top < maxLag) peaks.push(top);
  }
  if (peaks.length === 0) return null;

  const highest = Math.max(...peaks.map((peak) => likeness[peak]));
  if (highest < 0.8) return null;
  // Lấy đỉnh đủ cao đầu tiên, không lấy đỉnh cao nhất, để không tụt xuống một quãng tám.
  const best = peaks.find((peak) => likeness[peak] >= highest * 0.9)!;

  const [left, middle, right] = [likeness[best - 1], likeness[best], likeness[best + 1]];
  const curve = left - 2 * middle + right;
  const shift = curve === 0 ? 0 : (left - right) / (2 * curve);
  return sampleRate / (best + shift);
}
