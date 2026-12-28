import styles from "./chords.module.css";
import { describeShape, type Shape } from "@/lib/chords";

const FRETS = 5;
const GAP = 34;
const FRET = 40;
const TOP = 34;
const LEFT = 34;

/** Hình cần đàn nhìn thẳng. `mirrored` lật ngang cho người thuận tay trái. */
export function ChordDiagram({ shape, mirrored }: { shape: Shape; mirrored: boolean }) {
  const pressed = shape.filter((fret): fret is number => fret !== null && fret > 0);
  const lowest = Math.min(...pressed);
  const highest = Math.max(...pressed);
  const first = highest <= FRETS ? 1 : lowest;
  const last = shape.length - 1;
  const x = (string: number) => LEFT + (mirrored ? last - string : string) * GAP;
  const y = (fret: number) => TOP + (fret - first + 0.5) * FRET;

  // Một ngón chặn nhiều dây: không còn dây buông và ngăn thấp nhất có từ hai dây.
  const onLowest = shape.flatMap((fret, string) => (fret === lowest ? [string] : []));
  const barre = !shape.includes(0) && onLowest.length > 1;
  const width = LEFT * 2 + last * GAP;

  return (
    <svg
      viewBox={`0 0 ${width} ${TOP + FRETS * FRET + 8}`}
      className={styles.diagram}
      role="img"
      aria-label={`Thế bấm: ${describeShape(shape)}`}
    >
      {Array.from({ length: FRETS + 1 }, (_, fret) => (
        <line
          key={fret}
          x1={LEFT}
          x2={LEFT + last * GAP}
          y1={TOP + fret * FRET}
          y2={TOP + fret * FRET}
          strokeWidth={fret === 0 && first === 1 ? 6 : 1.5}
        />
      ))}
      {shape.map((_, string) => (
        <line key={string} x1={x(string)} x2={x(string)} y1={TOP} y2={TOP + FRETS * FRET} strokeWidth={2.6 - string * 0.25} />
      ))}
      {first > 1 ? (
        <text x={LEFT - 14} y={y(first) + 5} textAnchor="end">
          {first}
        </text>
      ) : null}
      {barre ? (
        <line
          x1={x(onLowest[0])}
          x2={x(onLowest[onLowest.length - 1])}
          y1={y(lowest)}
          y2={y(lowest)}
          className={styles.barre}
        />
      ) : null}
      {shape.map((fret, string) =>
        fret ? (
          <circle key={string} cx={x(string)} cy={y(fret)} r={12} className={styles.finger} />
        ) : (
          <text key={string} x={x(string)} y={TOP - 13} textAnchor="middle">
            {fret === null ? "×" : "○"}
          </text>
        ),
      )}
    </svg>
  );
}
