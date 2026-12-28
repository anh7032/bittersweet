"use client";

import { useState } from "react";
import tool from "../tool.module.css";
import { ChordDiagram } from "./chord-diagram";
import styles from "./chords.module.css";
import {
  chordShape,
  FRETTED,
  QUALITIES,
  ROOTS,
  shapeNotes,
  type Fretted,
  type Quality,
} from "@/lib/chords";
import { playNote } from "@/lib/pluck";

export function ChordBook() {
  const [instrument, setInstrument] = useState<Fretted>("guitar");
  const [root, setRoot] = useState(9);
  const [quality, setQuality] = useState<Quality>("thu");
  const [mirrored, setMirrored] = useState(false);

  const { name, letter } = ROOTS[root];
  const { label, suffix, tones, mood } = QUALITIES[quality];

  function play(next: { instrument?: Fretted; root?: number; quality?: Quality } = {}) {
    const on = next.instrument ?? instrument;
    const shape = chordShape(on, next.root ?? root, next.quality ?? quality);
    shapeNotes(on, shape).forEach((note, index) => playNote(note, index * 0.05));
  }

  return (
    <div className={styles.book}>
      <div className={styles.controls}>
        <fieldset className={tool.choices}>
          <legend>Nhạc cụ</legend>
          {(Object.keys(FRETTED) as Fretted[]).map((item) => (
            <label key={item} className={tool.choice}>
              <input
                type="radio"
                name="nhac-cu"
                checked={instrument === item}
                onChange={() => setInstrument(item)}
              />
              {FRETTED[item].label}
            </label>
          ))}
          <label className={tool.choice}>
            <input
              type="checkbox"
              checked={mirrored}
              onChange={() => setMirrored(!mirrored)}
            />
            Thuận tay trái
          </label>
        </fieldset>
        <fieldset className={`${tool.choices} ${styles.roots}`}>
          <legend>Nốt gốc</legend>
          {ROOTS.map((item, index) => (
            <label key={item.letter} className={tool.choice}>
              <input
                type="radio"
                name="not-goc"
                aria-label={`${item.name}, ${item.letter}`}
                checked={root === index}
                onChange={() => {
                  setRoot(index);
                  play({ root: index });
                }}
              />
              {item.letter}
            </label>
          ))}
        </fieldset>
        <fieldset className={tool.choices}>
          <legend>Loại</legend>
          {(Object.keys(QUALITIES) as Quality[]).map((item) => (
            <label key={item} className={tool.choice}>
              <input
                type="radio"
                name="loai"
                checked={quality === item}
                onChange={() => {
                  setQuality(item);
                  play({ quality: item });
                }}
              />
              {QUALITIES[item].label}
            </label>
          ))}
        </fieldset>
      </div>

      <div className={styles.chord}>
        <h2 className={styles.name} aria-live="polite">
          {letter}
          {suffix}
          <span>
            {name} {label.toLowerCase()}
          </span>
        </h2>
        <ChordDiagram shape={chordShape(instrument, root, quality)} mirrored={mirrored} />
        <p>
          Gồm {tones.map((tone) => ROOTS[(root + tone) % 12].name).join(", ")}. Nghe {mood}.
        </p>
        <button type="button" className={tool.primary} onClick={() => play()}>
          Nghe hợp âm này
        </button>
      </div>
    </div>
  );
}
