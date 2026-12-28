"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import tool from "../tool.module.css";
import { KINDS, sound, trimTake, type Hit, type Kind } from "./pads";
import styles from "./studio.module.css";

export function Studio() {
  const [kind, setKind] = useState<Kind>("phim");
  const [octave, setOctave] = useState(0);
  const [keyboard, setKeyboard] = useState(true);
  const [state, setState] = useState<"idle" | "recording" | "playing">("idle");
  const [take, setTake] = useState<Hit[]>([]);
  const boardRef = useRef<HTMLDivElement>(null);
  const recorded = useRef<Hit[]>([]);
  const timers = useRef<number[]>([]);
  const pressing = useRef(new Set<number>());

  const flash = useCallback((index: number) => {
    boardRef.current
      ?.querySelectorAll("[data-pad]")
      [index]?.animate([{ backgroundColor: "#ff9c8f", color: "#38091a" }, {}], {
        duration: 320,
        easing: "ease-out",
      });
  }, []);

  const hit = useCallback(
    (index: number, at: number) => {
      const next = { kind, index, octave, at };
      sound(next);
      flash(index);
      if (state === "recording") recorded.current.push(next);
    },
    [flash, kind, octave, state],
  );

  useEffect(() => {
    if (!keyboard) return;
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const index = KINDS[kind].pads.findIndex((pad) => pad.code === event.code);
      if (index >= 0) hit(index, event.timeStamp);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [hit, keyboard, kind]);

  useEffect(() => {
    const lift = (event: globalThis.PointerEvent) => pressing.current.delete(event.pointerId);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", lift);
    return () => {
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
    };
  }, []);

  const stopPlaying = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };
  useEffect(() => stopPlaying, []);

  function toggleRecording() {
    if (state === "recording") {
      setTake(trimTake(recorded.current));
      setState("idle");
      return;
    }
    stopPlaying();
    recorded.current = [];
    setState("recording");
  }

  function togglePlaying() {
    stopPlaying();
    if (state === "playing") {
      setState("idle");
      return;
    }
    setState("playing");
    timers.current = [
      ...take.map((item) =>
        window.setTimeout(() => {
          setKind(item.kind);
          setOctave(item.octave);
          sound(item);
          // Chờ bảng phím của nhạc cụ vừa đổi hiện ra rồi mới nháy.
          requestAnimationFrame(() => flash(item.index));
        }, item.at),
      ),
      window.setTimeout(() => setState("idle"), take[take.length - 1].at + 800),
    ];
  }

  function handlePointer(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.type === "pointerdown") {
      pressing.current.add(event.pointerId);
      // Màn cảm ứng giữ ngón tay ở phím đầu tiên; thả ra để vuốt qua các phím khác.
      event.currentTarget.releasePointerCapture(event.pointerId);
    } else if (!pressing.current.has(event.pointerId)) {
      // Màn cảm ứng báo "đi vào phím" ngay trước khi báo "chạm", tính cả hai là kêu hai lần.
      return;
    }
    hit(index, event.timeStamp);
  }

  const { pads, shop } = KINDS[kind];

  return (
    <div className={styles.studio}>
      <div className={styles.top}>
        <fieldset className={tool.choices}>
          <legend>Bạn muốn chơi</legend>
          {(Object.keys(KINDS) as Kind[]).map((item) => (
            <label key={item} className={tool.choice}>
              <input
                type="radio"
                name="loai"
                checked={kind === item}
                onChange={() => setKind(item)}
              />
              {KINDS[item].label}
            </label>
          ))}
        </fieldset>
        {kind === "phim" ? (
          <fieldset className={tool.choices}>
            <legend>Quãng</legend>
            {[-1, 0, 1].map((value) => (
              <label key={value} className={tool.choice}>
                <input
                  type="radio"
                  name="quang"
                  checked={octave === value}
                  onChange={() => setOctave(value)}
                />
                {["Trầm", "Giữa", "Cao"][value + 1]}
              </label>
            ))}
          </fieldset>
        ) : null}
      </div>

      <div ref={boardRef} className={kind === "phim" ? styles.keys : styles.pads}>
        {pads.map((pad, index) => (
          <button
            key={pad.name}
            type="button"
            data-pad
            className={pad.black ? styles.black : kind === "phim" ? styles.white : styles.pad}
            onPointerDown={(event) => handlePointer(event, index)}
            onPointerEnter={(event) => handlePointer(event, index)}
            onClick={(event) => {
              // detail = 0 là bấm bằng Enter, phím cách hoặc trình đọc màn hình.
              if (event.detail === 0) hit(index, event.timeStamp);
            }}
          >
            <span className={styles.padName}>{pad.name}</span>
            {keyboard ? (
              <kbd className={styles.key} aria-hidden="true">
                {pad.code.slice(3)}
              </kbd>
            ) : null}
          </button>
        ))}
      </div>

      <div className={styles.bottom}>
        <button type="button" className={tool.primary} onClick={toggleRecording}>
          {state === "recording" ? "Dừng thu" : "Thu lại"}
        </button>
        <button
          type="button"
          className={tool.quiet}
          disabled={take.length === 0 || state === "recording"}
          onClick={togglePlaying}
        >
          {state === "playing" ? "Dừng phát" : "Nghe đoạn vừa thu"}
        </button>
        <label className={`${tool.choice} ${styles.keyboard}`}>
          <input
            type="checkbox"
            checked={keyboard}
            onChange={() => setKeyboard(!keyboard)}
          />
          Chơi bằng bàn phím
        </label>
      </div>
      <p className={styles.status} role="status">
        {state === "recording"
          ? "Đang thu, chơi đi. Dài tối đa một phút."
          : take.length > 0
            ? `Đoạn vừa thu có ${take.length} tiếng. Tải lại trang là mất.`
            : ""}
      </p>
      <Link href={shop.href} className={styles.shop}>
        {shop.label}
      </Link>
    </div>
  );
}
