/** Sáu dây của trang chủ. Chỉ dây Đô đổi giữa hai hợp âm, lệch đúng nửa cung. */
export const MOODS = {
  buon: { label: "Buồn", chord: "La thứ", third: "Đô" },
  vui: { label: "Vui", chord: "La trưởng", third: "Đô thăng" },
} as const;
export type Mood = keyof typeof MOODS;

export const THIRD_STRING = 3;

/** Số nốt MIDI, dây trầm trước. */
export function chordNotes(mood: Mood): number[] {
  return [45, 52, 57, mood === "buon" ? 60 : 61, 64, 69];
}

export function noteToHz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** Tiếng dây gảy bằng thuật toán Karplus–Strong: một hạt nhiễu chạy vòng và mòn dần. */
export function pluckSamples(
  hz: number,
  sampleRate: number,
  seconds = 2.4,
  random: () => number = Math.random,
): Float32Array<ArrayBuffer> {
  const period = Math.max(2, Math.round(sampleRate / hz));
  const samples = new Float32Array(Math.floor(sampleRate * seconds));
  for (let i = 0; i < period && i < samples.length; i += 1) {
    samples[i] = random() * 2 - 1;
  }
  // Dây cao vòng nhiều lần hơn nên mỗi vòng phải mòn ít hơn.
  const keep = 0.5 * 0.001 ** (1 / (hz * seconds));
  for (let i = period; i < samples.length; i += 1) {
    samples[i] = keep * (samples[i - period] + samples[i - period + 1]);
  }
  // Hạ về 0 ở đoạn cuối để không nghe tiếng "bụp".
  const tail = Math.min(samples.length, Math.floor(sampleRate * 0.1));
  for (let i = 0; i < tail; i += 1) {
    samples[samples.length - 1 - i] *= i / tail;
  }
  return samples;
}

let context: AudioContext | null = null;
const buffers = new Map<number, AudioBuffer>();

/** Chỉ gọi khi khách bấm: trình duyệt chặn tiếng tự phát, và web cũng không tự kêu. */
export function openAudio(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  // Độ trễ thấp nhất máy cho phép, để tiếng ra ngay lúc bấm.
  context ??= new AudioContext({ latencyHint: "interactive" });
  void context.resume();
  return context;
}

export function playNote(note: number, delay = 0, volume = 0.22): void {
  const context = openAudio();
  if (!context) return;

  let buffer = buffers.get(note);
  if (!buffer) {
    const samples = pluckSamples(noteToHz(note), context.sampleRate);
    buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    buffers.set(note, buffer);
  }
  const source = context.createBufferSource();
  const gain = context.createGain();
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(gain).connect(context.destination);
  source.start(context.currentTime + delay);
}
