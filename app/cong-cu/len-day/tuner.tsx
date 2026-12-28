"use client";

import { useEffect, useRef, useState } from "react";
import tool from "../tool.module.css";
import styles from "./tuner.module.css";
import {
  detectPitch,
  hzToNote,
  nearestTarget,
  noteName,
  TUNINGS,
  type Tuning,
} from "@/lib/pitch";
import { noteToHz, playNote } from "@/lib/pluck";

/** Lệch trong khoảng này thì tai thường không còn nghe ra. */
const IN_TUNE = 5;
const READ_EVERY = 80;
const HOLD_READING = 1200;
const SAMPLE_LENGTH = 2500;

type Mode = Tuning | "tu-do";
const MODES = [...(Object.keys(TUNINGS) as Tuning[]), "tu-do"] as const;

function micError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") {
    return "Trình duyệt đang chặn micro. Bấm biểu tượng cạnh địa chỉ web, cho phép micro, rồi bật lại.";
  }
  if (name === "NotFoundError") {
    return "Máy này không có micro. Bạn vẫn bấm vào tên dây để nghe nốt mẫu được.";
  }
  return "Không mở được micro. Đóng app khác đang dùng micro rồi thử lại.";
}

export function Tuner() {
  const [mode, setMode] = useState<Mode>("guitar");
  const [locked, setLocked] = useState<number | null>(null);
  const [state, setState] = useState<"off" | "starting" | "on">("off");
  const [error, setError] = useState("");
  const [note, setNote] = useState<number | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const sampleTimer = useRef(0);

  useEffect(() => () => stopRef.current(), []);

  const strings = mode === "tu-do" ? undefined : TUNINGS[mode].strings;
  const target =
    locked ?? (note === null ? null : nearestTarget(note, strings));
  const cents =
    note === null || target === null ? null : Math.round((note - target) * 100);
  const inTune = cents !== null && Math.abs(cents) <= IN_TUNE;
  const advice =
    cents === null
      ? state === "on"
        ? "Đang nghe, gảy một dây đi."
        : "Micro đang tắt."
      : inTune
        ? "Đúng rồi."
        : cents < 0
          ? "Thấp quá, căng dây thêm."
          : "Cao quá, nới dây ra.";

  async function start() {
    setError("");
    setState("starting");
    let stream: MediaStream | null = null;
    let left = false;
    stopRef.current = () => {
      left = true;
    };
    try {
      // Bộ lọc giọng nói của trình duyệt làm méo tiếng đàn nên phải tắt.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (left) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let recent: number[] = [];
      let heardAt = 0;

      const timer = window.setInterval(() => {
        // Đừng để micro nghe chính tiếng mẫu rồi báo là đúng.
        if (sampleTimer.current) return;
        const now = performance.now();
        analyser.getFloatTimeDomainData(samples);
        const hz = detectPitch(samples, context.sampleRate);
        if (hz === null) {
          if (now - heardAt > HOLD_READING) {
            recent = [];
            setNote(null);
          }
          return;
        }
        heardAt = now;
        const heard = hzToNote(hz);
        // Đổi sang dây khác thì bỏ các lần đo cũ.
        if (recent.length > 0 && Math.abs(recent[recent.length - 1] - heard) > 1) recent = [];
        recent = [...recent.slice(-4), heard];
        setNote([...recent].sort((a, b) => a - b)[recent.length >> 1]);
      }, READ_EVERY);

      const tracks = stream.getTracks();
      const stop = () => {
        window.clearInterval(timer);
        tracks.forEach((track) => track.stop());
        void context.close();
        setNote(null);
        setState("off");
      };
      stopRef.current = stop;
      tracks[0].addEventListener("ended", stop, { once: true });
      setState("on");
    } catch (cause) {
      stream?.getTracks().forEach((track) => track.stop());
      setError(micError(cause));
      setState("off");
    }
  }

  function playSample(string: number) {
    window.clearTimeout(sampleTimer.current);
    sampleTimer.current = window.setTimeout(() => {
      sampleTimer.current = 0;
    }, SAMPLE_LENGTH);
    setNote(null);
    setLocked(string);
    playNote(string, 0, 0.5);
  }

  const shown = target === null ? null : noteName(target);

  return (
    <div className={tool.panel}>
      <fieldset className={tool.choices}>
        <legend>Bạn lên dây cho</legend>
        {MODES.map((item) => (
          <label key={item} className={tool.choice}>
            <input
              type="radio"
              name="nhac-cu"
              checked={mode === item}
              onChange={() => {
                setMode(item);
                setLocked(null);
              }}
            />
            {item === "tu-do" ? "Nốt bất kỳ" : TUNINGS[item].label}
          </label>
        ))}
      </fieldset>

      <div className={styles.dial} data-tuned={inTune || undefined}>
        <p className={styles.note}>{shown ? shown.name : "–"}</p>
        <p className={styles.hz}>
          {shown && target !== null
            ? `${shown.letter} · ${noteToHz(target).toFixed(1).replace(".", ",")} Hz`
            : "Chưa nghe thấy nốt nào"}
        </p>
        <div className={styles.scale} aria-hidden="true">
          <span className={styles.middle} />
          {cents === null ? null : (
            <span
              className={styles.needle}
              style={{ left: `${50 + Math.max(-50, Math.min(50, cents))}%` }}
            />
          )}
        </div>
        <div className={styles.ends} aria-hidden="true">
          <span>Thấp</span>
          <span>
            {cents === null
              ? ""
              : Math.abs(cents) > 50
                ? "Lệch hơn nửa cung"
                : `${cents > 0 ? "+" : ""}${cents} cent`}
          </span>
          <span>Cao</span>
        </div>
        <p className={styles.advice} role="status">
          {advice}
        </p>
      </div>

      <div className={styles.actions}>
        {state === "on" ? (
          <button type="button" className={tool.quiet} onClick={() => stopRef.current()}>
            Tắt micro
          </button>
        ) : (
          <button
            type="button"
            className={tool.primary}
            disabled={state === "starting"}
            onClick={start}
          >
            {state === "starting" ? "Đang mở micro…" : "Bật micro"}
          </button>
        )}
        <p className={styles.privacy}>
          Tiếng chỉ được đo ngay trên máy bạn, web không ghi lại và không gửi đi đâu.
        </p>
      </div>
      {error ? (
        <p className={tool.error} role="alert">
          {error}
        </p>
      ) : null}

      {strings ? (
        <section className={styles.samples} aria-labelledby="not-mau">
          <h2 id="not-mau">Nghe nốt mẫu</h2>
          <ul className={styles.strings}>
            {strings.map((string, index) => (
              <li key={string}>
                <button
                  type="button"
                  className={styles.string}
                  aria-pressed={locked === string}
                  onClick={() => playSample(string)}
                >
                  <span className={styles.stringNumber}>Dây {strings.length - index}</span>
                  <span className={styles.stringNote}>{noteName(string).name}</span>
                  <span>{noteName(string).letter}</span>
                </button>
              </li>
            ))}
          </ul>
          {locked === null ? null : (
            <button type="button" className={styles.unlock} onClick={() => setLocked(null)}>
              Bỏ chọn, để web tự nhận dây
            </button>
          )}
        </section>
      ) : null}
    </div>
  );
}
