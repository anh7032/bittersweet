"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import page from "../dat-hang/checkout.module.css";
import styles from "./compare.module.css";
import { createAbPlayer, type AbPlayer } from "@/lib/ab-audio";
import { formatVnd } from "@/lib/money";
import type { Recording } from "@/lib/recordings";

type Status = "idle" | "loading" | "playing" | "paused" | "error";

const LETTERS = ["A", "B"] as const;

export function AbView({ pair }: { pair: [Recording, Recording] }) {
  const [status, setStatus] = useState<Status>("idle");
  const [selected, setSelected] = useState<0 | 1>(0);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const playerRef = useRef<AbPlayer | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const selectedRef = useRef<0 | 1>(0);

  useEffect(
    () => () => {
      // Rời trang lúc đang tải thì chưa có player, vẫn phải đóng context.
      if (playerRef.current) playerRef.current.close();
      else void contextRef.current?.close();
      contextRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (status !== "playing") return;
    const timer = setInterval(
      () => setPosition(playerRef.current?.position() ?? 0),
      200,
    );
    return () => clearInterval(timer);
  }, [status]);

  async function start() {
    const context = new AudioContext();
    contextRef.current = context;
    // iPhone đang gạt im lặng vẫn phát được, như khi nghe nhạc.
    const { audioSession } = navigator as { audioSession?: { type: string } };
    if (audioSession) audioSession.type = "playback";

    setStatus("loading");
    try {
      const player = await createAbPlayer(
        context,
        [pair[0].url, pair[1].url],
        () => {
          setStatus("paused");
          setPosition(0);
        },
      );
      if (contextRef.current !== context) return;
      playerRef.current = player;
      player.select(selectedRef.current);
      setDuration(player.duration);
      await player.play();
      setStatus("playing");
    } catch (error) {
      if (contextRef.current !== context) return;
      console.error(error);
      void context.close();
      contextRef.current = null;
      setStatus("error");
    }
  }

  async function toggle() {
    const player = playerRef.current;
    if (!player) return start();
    if (status === "playing") {
      await player.pause();
      setStatus("paused");
    } else {
      await player.play();
      setStatus("playing");
    }
  }

  function choose(index: 0 | 1) {
    setSelected(index);
    selectedRef.current = index;
    playerRef.current?.select(index);
  }

  async function seek(seconds: number) {
    setPosition(seconds);
    await playerRef.current?.play(seconds);
    setStatus("playing");
  }

  return (
    <div className={styles.player}>
      <fieldset className={styles.pair}>
        <legend className={page.heading}>Đang nghe</legend>
        {pair.map((item, index) => (
          <label key={item.id} className={styles.side}>
            <input
              type="radio"
              name="dang-nghe"
              checked={selected === index}
              onChange={() => choose(index as 0 | 1)}
              className={styles.radio}
            />
            <span className={styles.letter} aria-hidden="true">
              {LETTERS[index]}
            </span>
            {item.image ? (
              <Image
                src={item.image}
                alt=""
                width={400}
                height={400}
                unoptimized
                className={styles.photo}
              />
            ) : (
              <span className={styles.noPhoto}>Chưa có ảnh</span>
            )}
            <span className={styles.name}>{item.name}</span>
            <span className="price">{formatVnd(item.price)}</span>
          </label>
        ))}
      </fieldset>

      <div className={styles.controls}>
        <button
          type="button"
          className={page.primaryAction}
          disabled={status === "loading"}
          onClick={toggle}
        >
          {status === "loading"
            ? "Đang tải hai bản thu…"
            : status === "playing"
              ? "Tạm dừng"
              : status === "error"
                ? "Thử lại"
                : "Phát"}
        </button>
        <input
          type="range"
          aria-label="Tua tới"
          aria-valuetext={`${Math.round(position)} trên ${Math.round(duration)} giây`}
          min={0}
          max={duration || 1}
          step={0.1}
          value={position}
          disabled={duration === 0}
          onChange={(event) => seek(event.target.valueAsNumber)}
          className={styles.seek}
        />
      </div>
      {status === "error" ? (
        <p role="alert" className={page.error}>
          Không tải được bản thu. Kiểm tra mạng rồi thử lại.
        </p>
      ) : null}

      <p className={page.muted}>
        Hai bản chạy cùng lúc, bấm A hoặc B để đổi tiếng ngay giữa câu nhạc. Bản
        to hơn đã được hạ xuống cho dễ so.
      </p>
      <ul className={styles.links}>
        {pair.map((item) => (
          <li key={item.id}>
            <Link href={`/san-pham/${item.slug}`} prefetch={false}>
              Xem {item.name}
            </Link>
            <span className={page.muted}>
              {" "}
              Bản thu: {item.credit}
              {item.isSample ? ". Hàng mẫu, tiệm chưa bán." : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
