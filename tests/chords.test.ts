import { describe, expect, it } from "vitest";
import {
  chordShape,
  describeShape,
  FRETTED,
  QUALITIES,
  ROOTS,
  shapeNotes,
  type Fretted,
  type Quality,
} from "@/lib/chords";

const all = (Object.keys(FRETTED) as Fretted[]).flatMap((instrument) =>
  (Object.keys(QUALITIES) as Quality[]).flatMap((quality) =>
    ROOTS.map((root, index) => ({ instrument, quality, index, name: `${instrument} ${root.letter}${QUALITIES[quality].suffix}` })),
  ),
);

describe("bảng hợp âm", () => {
  it.each(all)("$name bấm ra đúng nốt", ({ instrument, quality, index }) => {
    const shape = chordShape(instrument, index, quality);
    const notes = shapeNotes(instrument, shape);
    const heard = new Set(notes.map((note) => (note - index + 120) % 12));
    const tones: readonly number[] = QUALITIES[quality].tones;

    expect([...heard].filter((tone) => !tones.includes(tone))).toEqual([]);
    // Được bỏ nốt quãng năm, không được bỏ nốt gốc hay nốt quyết định vui buồn.
    for (const tone of tones) if (tone !== 7) expect(heard).toContain(tone);
    if (instrument === "guitar") expect(notes[0] % 12).toBe(index);

    const pressed = shape.filter((fret): fret is number => fret !== null && fret > 0);
    expect(Math.max(...pressed) - Math.min(...pressed)).toBeLessThan(4);
  });

  it("đọc thế bấm thành lời", () => {
    expect(describeShape(chordShape("guitar", 0, "truong"))).toBe(
      "dây 6 không gảy, dây 5 ngăn 3, dây 4 ngăn 2, dây 3 buông, dây 2 ngăn 1, dây 1 buông",
    );
  });
});
