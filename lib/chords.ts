/** Mười hai nốt gốc; chỉ số trong mảng là số nửa cung tính từ Đô. */
export const ROOTS = [
  { name: "Đô", letter: "C" },
  { name: "Đô thăng", letter: "C#" },
  { name: "Rê", letter: "D" },
  { name: "Rê thăng", letter: "D#" },
  { name: "Mi", letter: "E" },
  { name: "Fa", letter: "F" },
  { name: "Fa thăng", letter: "F#" },
  { name: "Sol", letter: "G" },
  { name: "Sol thăng", letter: "G#" },
  { name: "La", letter: "A" },
  { name: "La thăng", letter: "A#" },
  { name: "Si", letter: "B" },
] as const;

export const QUALITIES = {
  truong: { label: "Trưởng", suffix: "", tones: [0, 4, 7], mood: "sáng, vui" },
  thu: { label: "Thứ", suffix: "m", tones: [0, 3, 7], mood: "trầm, buồn" },
  bay: { label: "Bảy", suffix: "7", tones: [0, 4, 7, 10], mood: "lửng, muốn đi tiếp" },
} as const;
export type Quality = keyof typeof QUALITIES;

export const FRETTED = {
  guitar: { label: "Guitar", open: [40, 45, 50, 55, 59, 64] },
  ukulele: { label: "Ukulele", open: [67, 60, 64, 69] },
} as const;
export type Fretted = keyof typeof FRETTED;

/** Ngăn bấm từ dây trầm tới dây cao, `null` là dây không gảy. */
export type Shape = readonly (number | null)[];

const read = (text: string): Shape =>
  [...text].map((mark) => (mark === "x" ? null : Number(mark)));

const GUITAR_OPEN: Record<string, string> = {
  C: "x32010", C7: "x32310",
  D: "xx0232", Dm: "xx0231", D7: "xx0212",
  E: "022100", Em: "022000", E7: "020100",
  G: "320003", G7: "320001",
  A: "x02220", Am: "x02210", A7: "x02020",
  B7: "x21202",
};
/** Thế chặn: dời nguyên thế Mi hoặc thế La lên cổ đàn. */
const GUITAR_BARRE: Record<Quality, { onE: string; onA: string }> = {
  truong: { onE: "022100", onA: "x02220" },
  thu: { onE: "022000", onA: "x02210" },
  bay: { onE: "020100", onA: "x02020" },
};
const UKULELE: Record<Quality, readonly string[]> = {
  truong: ["0003", "1114", "2220", "0331", "4442", "2010", "3121", "0232", "5343", "2100", "3211", "4322"],
  thu: ["0333", "1104", "2210", "3321", "0432", "1013", "2120", "0231", "4342", "2000", "3111", "4222"],
  bay: ["0001", "1112", "2223", "3334", "1202", "2313", "3424", "0212", "1323", "0100", "1211", "2322"],
};

export function chordShape(instrument: Fretted, root: number, quality: Quality): Shape {
  if (instrument === "ukulele") return read(UKULELE[quality][root]);

  const open = GUITAR_OPEN[ROOTS[root].letter + QUALITIES[quality].suffix];
  if (open) return read(open);
  const onE = (root + 8) % 12;
  const onA = (root + 3) % 12;
  const [text, move] =
    onE < onA ? [GUITAR_BARRE[quality].onE, onE] : [GUITAR_BARRE[quality].onA, onA];
  return read(text).map((fret) => (fret === null ? null : fret + move));
}

export function shapeNotes(instrument: Fretted, shape: Shape): number[] {
  return FRETTED[instrument].open.flatMap((note, string) => {
    const fret = shape[string];
    return fret === null ? [] : [note + fret];
  });
}

/** Thế bấm đọc thành lời, cho người dùng trình đọc màn hình. */
export function describeShape(shape: Shape): string {
  return shape
    .map((fret, index) => {
      const string = `dây ${shape.length - index}`;
      if (fret === null) return `${string} không gảy`;
      return fret === 0 ? `${string} buông` : `${string} ngăn ${fret}`;
    })
    .join(", ");
}
