export const MIN_BPM = 30;
export const MAX_BPM = 240;

export function clampBpm(bpm: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

/**
 * Giờ của từng tiếng gõ, tính bằng phép nhân từ một mốc cố định.
 * Cộng dồn từng khoảng sẽ tích sai số và trôi nhịp sau vài phút.
 */
export type Clock = { anchor: number; count: number; step: number };

export function pulseTime({ anchor, count, step }: Clock): number {
  return anchor + count * step;
}

/** Đổi tốc độ từ tiếng gõ kế tiếp, không làm khựng nhịp đang chạy. */
export function retime(clock: Clock, step: number): Clock {
  return step === clock.step ? clock : { anchor: pulseTime(clock), count: 0, step };
}

export function pulseStep(bpm: number, division: number): number {
  return 60 / bpm / division;
}

/** Tốc độ từ các lần gõ tay (mili giây). Ngừng quá 2 giây thì coi như gõ lại từ đầu. */
export function tapTempo(taps: readonly number[]): number | null {
  let first = taps.length - 1;
  while (first > 0 && taps[first] - taps[first - 1] <= 2000) first -= 1;
  const recent = taps.slice(first).slice(-8);
  if (recent.length < 2) return null;
  return clampBpm((60000 * (recent.length - 1)) / (recent[recent.length - 1] - recent[0]));
}
