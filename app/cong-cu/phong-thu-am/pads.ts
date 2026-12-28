import { chordShape, QUALITIES, ROOTS, shapeNotes, type Quality } from "@/lib/chords";
import { playNote } from "@/lib/pluck";
import { DRUMS, playDrum, playKey } from "@/lib/synth";

export type Kind = "phim" | "trong" | "dem";
export type Pad = { name: string; code: string; black?: boolean };

/** Hợp âm của vô số bài hát quen: cùng giọng Đô trưởng và La thứ. */
const CHORDS: readonly (readonly [root: number, quality: Quality])[] = [
  [9, "thu"], [5, "truong"], [0, "truong"], [7, "truong"], [2, "thu"], [4, "thu"],
];

/** Dùng vị trí phím chứ không dùng chữ, để bộ gõ tiếng Việt không làm sai nốt. */
const KEY_CODES = "AWSEDFTGYHUJK";
const PAD_CODES = "ASDFGHJK";

const padsFrom = (names: readonly string[], codes: string): Pad[] =>
  names.map((name, index) => ({ name, code: `Key${codes[index]}` }));

export const KINDS: Record<Kind, { label: string; pads: readonly Pad[]; shop: { href: string; label: string } }> = {
  phim: {
    label: "Phím",
    pads: padsFrom([...ROOTS.map((root) => root.name), "Đô cao"], KEY_CODES).map(
      (pad) => ({ ...pad, black: pad.name.includes("thăng") }),
    ),
    shop: { href: "/nhac-cu/phim", label: "Xem piano và keyboard thật" },
  },
  trong: {
    label: "Trống",
    pads: padsFrom(DRUMS.map((drum) => drum.name), PAD_CODES),
    shop: { href: "/nhac-cu/trong-go", label: "Xem trống thật" },
  },
  dem: {
    label: "Đệm đàn",
    pads: padsFrom(
      CHORDS.map(([root, quality]) => `${ROOTS[root].name} ${QUALITIES[quality].label.toLowerCase()}`),
      PAD_CODES,
    ),
    shop: { href: "/nhac-cu/guitar-ukulele", label: "Xem guitar thật" },
  },
};

export type Hit = { at: number; kind: Kind; index: number; octave: number };

export function sound({ kind, index, octave }: Omit<Hit, "at">): void {
  if (kind === "phim") playKey(60 + index + octave * 12);
  else if (kind === "trong") playDrum(index);
  else {
    const [root, quality] = CHORDS[index];
    shapeNotes("guitar", chordShape("guitar", root, quality)).forEach((note, string) =>
      playNote(note, string * 0.028, 0.2),
    );
  }
}

export const LONGEST_TAKE = 60_000;

/** Đoạn thu bắt đầu từ tiếng đầu tiên, dài tối đa một phút. */
export function trimTake(hits: readonly Hit[]): Hit[] {
  const start = hits[0]?.at ?? 0;
  return hits
    .map((hit) => ({ ...hit, at: hit.at - start }))
    .filter((hit) => hit.at <= LONGEST_TAKE);
}
