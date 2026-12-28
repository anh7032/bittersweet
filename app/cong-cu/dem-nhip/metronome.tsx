"use client";

import { useEffect, useRef, useState } from "react";
import tool from "../tool.module.css";
import styles from "./metronome.module.css";
import {
  clampBpm,
  MAX_BPM,
  MIN_BPM,
  pulseStep,
  pulseTime,
  retime,
  tapTempo,
  type Clock,
} from "@/lib/metronome";

const BEATS = [2, 3, 4, 6] as const;
const DIVISIONS = [
  { value: 1, label: "Không chia" },
  { value: 2, label: "Chia đôi" },
  { value: 3, label: "Chia ba" },
] as const;

type Settings = { bpm: number; beats: number; division: number };

function click(context: AudioContext, output: AudioNode, at: number, kind: 0 | 1 | 2) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = [1760, 1175, 880][kind];
  gain.gain.setValueAtTime([0.6, 0.4, 0.16][kind], at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
  oscillator.connect(gain).connect(output);
  oscillator.start(at);
  oscillator.stop(at + 0.06);
}

/** Trả về hàm dừng. `read` lấy cài đặt mới nhất để đổi tốc độ khi đang chạy. */
function run(read: () => Settings, onBeat: (beat: number) => void): () => void {
  const context = new AudioContext();
  void context.resume();
  let { bpm, beats, division } = read();
  let clock: Clock = {
    anchor: context.currentTime + 0.1,
    count: 0,
    step: pulseStep(bpm, division),
  };
  let pulse = 0;
  let waiting: { at: number; beat: number }[] = [];

  // Tiếng được hẹn trước trên đồng hồ âm thanh; bộ hẹn giờ của trình duyệt chỉ nhắc hẹn thêm.
  const schedule = () => {
    // Tab bị ẩn thì trình duyệt chỉ nhắc mỗi giây một lần nên phải hẹn xa hơn.
    const until = context.currentTime + (document.hidden ? 1.6 : 0.12);
    const next = read();
    if (next.beats !== beats || next.division !== division) pulse = 0;
    ({ bpm, beats, division } = next);
    clock = retime(clock, pulseStep(bpm, division));
    // Máy vừa ngủ dậy: bỏ các tiếng đã lỡ thay vì phát dồn.
    if (pulseTime(clock) < context.currentTime) {
      clock = { ...clock, anchor: context.currentTime + 0.05, count: 0 };
    }
    while (pulseTime(clock) < until) {
      const at = pulseTime(clock);
      const onTheBeat = pulse % division === 0;
      click(context, context.destination, at, pulse === 0 ? 0 : onTheBeat ? 1 : 2);
      if (onTheBeat) waiting.push({ at, beat: pulse / division });
      clock.count += 1;
      pulse = (pulse + 1) % (beats * division);
    }
  };

  let frame = requestAnimationFrame(function show() {
    const due = waiting.filter(({ at }) => at <= context.currentTime);
    if (due.length > 0) {
      onBeat(due[due.length - 1].beat);
      waiting = waiting.slice(due.length);
    }
    frame = requestAnimationFrame(show);
  });
  schedule();
  const timer = window.setInterval(schedule, 25);
  document.addEventListener("visibilitychange", schedule);

  return () => {
    window.clearInterval(timer);
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", schedule);
    void context.close();
  };
}

export function Metronome() {
  const [settings, setSettings] = useState<Settings>({ bpm: 90, beats: 4, division: 1 });
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const latest = useRef(settings);
  const stopRef = useRef<() => void>(() => {});
  const taps = useRef<number[]>([]);

  useEffect(() => {
    latest.current = settings;
  }, [settings]);
  useEffect(() => () => stopRef.current(), []);

  const change = (part: Partial<Settings>) =>
    setSettings((current) => ({ ...current, ...part }));
  const nudge = (step: number) =>
    setSettings((current) => ({ ...current, bpm: clampBpm(current.bpm + step) }));

  function toggle() {
    stopRef.current();
    stopRef.current = running ? () => {} : run(() => latest.current, setBeat);
    setBeat(-1);
    setRunning(!running);
  }

  function tap(at: number) {
    taps.current = [...taps.current.slice(-8), at];
    const bpm = tapTempo(taps.current);
    if (bpm) change({ bpm });
  }

  return (
    <div className={tool.panel}>
      <div className={styles.beats} aria-hidden="true">
        {Array.from({ length: settings.beats }, (_, index) => (
          <span key={index} data-on={beat === index || undefined} />
        ))}
      </div>

      <p className={styles.tempo}>
        <span className={styles.bpm}>{settings.bpm}</span> nhịp mỗi phút
      </p>
      <div className={styles.speed}>
        <button type="button" className={tool.quiet} aria-label="Chậm lại 1 nhịp" onClick={() => nudge(-1)}>
          −
        </button>
        <input
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={settings.bpm}
          aria-label="Tốc độ, nhịp mỗi phút"
          className={styles.slider}
          onChange={(event) => change({ bpm: clampBpm(Number(event.target.value)) })}
        />
        <button type="button" className={tool.quiet} aria-label="Nhanh thêm 1 nhịp" onClick={() => nudge(1)}>
          +
        </button>
      </div>

      <div className={styles.actions}>
        <button type="button" className={tool.primary} onClick={toggle}>
          {running ? "Dừng" : "Bắt đầu"}
        </button>
        <button type="button" className={tool.quiet} onPointerDown={(event) => tap(event.timeStamp)} onKeyDown={(event) => {
          if (!event.repeat && (event.key === " " || event.key === "Enter")) tap(event.timeStamp);
        }}>
          Gõ để lấy tốc độ
        </button>
      </div>

      <div className={styles.options}>
        <fieldset className={tool.choices}>
          <legend>Số phách mỗi nhịp</legend>
          {BEATS.map((value) => (
            <label key={value} className={tool.choice}>
              <input
                type="radio"
                name="so-phach"
                checked={settings.beats === value}
                onChange={() => change({ beats: value })}
              />
              {value}
            </label>
          ))}
        </fieldset>
        <fieldset className={tool.choices}>
          <legend>Chia nhỏ phách</legend>
          {DIVISIONS.map(({ value, label }) => (
            <label key={value} className={tool.choice}>
              <input
                type="radio"
                name="chia-phach"
                checked={settings.division === value}
                onChange={() => change({ division: value })}
              />
              {label}
            </label>
          ))}
        </fieldset>
      </div>
    </div>
  );
}
