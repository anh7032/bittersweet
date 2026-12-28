"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import styles from "./stage.module.css";
import { cutoutSrc } from "@/lib/families";
import {
  chordNotes,
  MOODS,
  playNote,
  THIRD_STRING,
  type Mood,
} from "@/lib/pluck";

const STRING_COUNT = 6;
const STRUM_GAP = 0.055;

type Pluck = { at: number; x: number; force: number };
type Shake = (index: number, x: number, force: number, delay?: number) => void;

const TRIO = [
  { slug: "nhac-cu-dan-toc", className: styles.pipa, width: 386, height: 1382 },
  { slug: "guitar-ukulele", className: styles.guitar, width: 431, height: 1368 },
  { slug: "violin-day-keo", className: styles.violin, width: 411, height: 1196 },
] as const;

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Stage() {
  const [mood, setMood] = useState<Mood>("vui");
  const stageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shakeRef = useRef<Shake>(() => {});
  const lastY = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let frame = 0;
    let width = 0;
    let height = 0;
    const plucks: Pluck[] = Array.from({ length: STRING_COUNT }, () => ({
      at: -Infinity,
      x: 0.3,
      force: 0,
    }));

    const draw = () => {
      frame = 0;
      const now = performance.now();
      let moving = false;
      context.clearRect(0, 0, width, height);
      for (let i = 0; i < STRING_COUNT; i += 1) {
        const { at, x: origin, force } = plucks[i];
        const age = (now - at) / 1000;
        const swing = age >= 0 && age < 3 ? force * Math.exp(-age * 2.2) : 0;
        if (age < 0) moving = true;
        const base = ((i + 0.5) / STRING_COUNT) * height;
        context.beginPath();
        context.moveTo(0, base);
        if (swing > 0.15) {
          moving = true;
          for (let px = 0; px <= width; px += 10) {
            const t = px / width;
            let y = 0;
            // Dây gảy là tổng các họa âm, họa âm cao tắt nhanh hơn.
            for (let n = 1; n <= 5; n += 1) {
              y +=
                (Math.sin(n * Math.PI * origin) / (n * n)) *
                Math.sin(n * Math.PI * t) *
                Math.cos(n * age * (34 + i * 5)) *
                Math.exp(-age * n * 0.7);
            }
            context.lineTo(px, base + y * swing);
          }
        }
        context.lineTo(width, base);
        context.lineWidth = 3.4 - i * 0.42;
        context.strokeStyle =
          i === THIRD_STRING ? "#ff9c8f" : `rgb(255 217 214 / ${0.42 + i * 0.05})`;
        context.stroke();
      }
      if (moving) frame = requestAnimationFrame(draw);
    };
    const shake: Shake = (index, x, force, delay = 0) => {
      if (reducedMotion()) return;
      plucks[index] = { at: performance.now() + delay * 1000, x, force };
      frame ||= requestAnimationFrame(draw);
    };
    shakeRef.current = shake;

    const sizes = new ResizeObserver(() => {
      const box = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    sizes.observe(canvas);

    // Lượt rung mở màn, không có tiếng.
    const opening = window.setTimeout(() => {
      for (let i = 0; i < STRING_COUNT; i += 1) shake(i, 0.3, 20, i * 0.07);
    }, 500);

    return () => {
      sizes.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(opening);
    };
  }, []);

  function strum(next: Mood) {
    setMood(next);
    chordNotes(next).forEach((note, index) => {
      playNote(note, index * STRUM_GAP);
      shakeRef.current(index, 0.25, 26, index * STRUM_GAP);
    });
  }

  /** Dây nằm giữa hai vị trí con trỏ thì coi như vừa bị gảy. */
  function handlePointer(event: PointerEvent<HTMLElement>) {
    const stage = stageRef.current;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!stage || !box) return;

    if (event.pointerType === "mouse" && !reducedMotion()) {
      const area = stage.getBoundingClientRect();
      stage.style.setProperty("--px", `${(event.clientX - area.left) / area.width - 0.5}`);
      stage.style.setProperty("--py", `${(event.clientY - area.top) / area.height - 0.5}`);
    }
    if ((event.target as HTMLElement).closest("a, button")) {
      lastY.current = null;
      return;
    }

    const y = event.clientY - box.top;
    const x = Math.min(0.95, Math.max(0.05, (event.clientX - box.left) / box.width));
    const pressed = event.type === "pointerdown";
    const from = pressed || lastY.current === null ? y : lastY.current;
    lastY.current = y;

    const gap = box.height / STRING_COUNT;
    const notes = chordNotes(mood);
    for (let i = 0; i < STRING_COUNT; i += 1) {
      const line = (i + 0.5) * gap;
      const crossed = pressed
        ? Math.abs(line - y) <= gap / 2
        : (from - line) * (y - line) < 0;
      if (!crossed) continue;
      shakeRef.current(i, x, pressed ? 26 : 13);
      // Rê chuột chỉ làm dây rung; phải bấm giữ mới có tiếng.
      if (event.buttons > 0) playNote(notes[i], 0, 0.3);
    }
  }

  return (
    <section
      ref={stageRef}
      className={styles.stage}
      data-mood={mood}
      onPointerDown={handlePointer}
      onPointerMove={handlePointer}
      onPointerLeave={() => {
        lastY.current = null;
        stageRef.current?.style.setProperty("--px", "0");
        stageRef.current?.style.setProperty("--py", "0");
      }}
    >
      <div className={styles.light} aria-hidden="true" />
      <div className={styles.band}>
        <canvas ref={canvasRef} className={styles.strings} aria-hidden="true" />
        <span className={styles.third} aria-hidden="true">
          {MOODS[mood].third}
        </span>
      </div>

      <div className={styles.trio} aria-hidden="true">
        {TRIO.map((item) => (
          <Image
            key={item.slug}
            src={cutoutSrc(item.slug)}
            alt=""
            width={item.width}
            height={item.height}
            unoptimized
            loading="eager"
            fetchPriority={item.slug === "violin-day-keo" ? "high" : "auto"}
            draggable={false}
            className={`${styles.instrument} ${item.className}`}
          />
        ))}
      </div>

      <div className={`container ${styles.inner}`}>
        <div className={styles.copy}>
          <h1 className={styles.slogan}>
            <span className={mood === "buon" ? styles.lit : undefined}>Buồn</span>{" "}
            <span className={mood === "vui" ? styles.lit : undefined}>vui</span> gì
            cũng thành nhạc.
          </h1>
          <p className={styles.lead}>
            Tiệm nhạc cụ ở Gò Vấp: từ guitar, piano, trống, kèn đến đàn tỳ bà và
            miếng gảy.
          </p>
          <div className={styles.actions}>
            <Link href="/nhac-cu" className={styles.primary}>
              Xem tất cả nhạc cụ
            </Link>
            <Link href="/nhac-cu-dau-tien" prefetch={false} className={styles.secondary}>
              Mới chơi, chưa biết chọn gì?
            </Link>
          </div>
        </div>

        <div className={styles.mood}>
          <p id="hop-am">
            Buồn và vui chỉ cách nhau một dây, lệch nửa cung. Bấm để nghe.
          </p>
          <div role="group" aria-labelledby="hop-am" className={styles.moodButtons}>
            {(Object.keys(MOODS) as Mood[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={mood === key}
                onClick={() => strum(key)}
                className={styles.moodButton}
              >
                <strong>{MOODS[key].label}</strong> {MOODS[key].chord}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
