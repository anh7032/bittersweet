import { noteToHz, openAudio } from "./pluck";

/** Tiếng phím: ba họa âm, họa âm cao tắt nhanh hơn. */
export function playKey(note: number): void {
  const context = openAudio();
  if (!context) return;
  const now = context.currentTime;
  for (const [times, volume, seconds] of [[1, 0.24, 1.8], [2, 0.09, 1], [4, 0.04, 0.4]]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = noteToHz(note) * times;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds);
  }
}

type DrumSound = {
  name: string;
  /** Phần thân trống: cao độ đầu, cao độ cuối, độ to, số giây. */
  body?: readonly [from: number, to: number, volume: number, seconds: number];
  /** Phần xoẹt của dây lò xo và lá đồng: lọc từ tần số nào, độ to, số giây. */
  noise?: readonly [above: number, volume: number, seconds: number];
};

export const DRUMS: readonly DrumSound[] = [
  { name: "Trống cái", body: [150, 45, 0.9, 0.35] },
  { name: "Trống con", body: [220, 160, 0.35, 0.14], noise: [1200, 0.45, 0.2] },
  { name: "Hi-hat đóng", noise: [7500, 0.3, 0.06] },
  { name: "Hi-hat mở", noise: [7000, 0.28, 0.45] },
  { name: "Tom cao", body: [240, 150, 0.6, 0.3] },
  { name: "Tom trầm", body: [140, 80, 0.7, 0.42] },
  { name: "Crash", noise: [4000, 0.35, 1.4] },
  { name: "Gõ vành", body: [1700, 1500, 0.3, 0.03], noise: [3000, 0.15, 0.03] },
];

let hiss: AudioBuffer | null = null;

export function playDrum(index: number): void {
  const context = openAudio();
  const drum = DRUMS[index];
  if (!context || !drum) return;
  const now = context.currentTime;

  if (drum.body) {
    const [from, to, volume, seconds] = drum.body;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + seconds * 0.4);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + seconds);
  }
  if (drum.noise) {
    const [above, volume, seconds] = drum.noise;
    if (!hiss) {
      hiss = context.createBuffer(1, context.sampleRate * 1.5, context.sampleRate);
      const samples = hiss.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = hiss;
    filter.type = "highpass";
    filter.frequency.value = above;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(now);
    source.stop(now + seconds);
  }
}
