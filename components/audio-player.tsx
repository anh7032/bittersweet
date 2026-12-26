"use client";

import { useRef, useState } from "react";
import styles from "./audio-player.module.css";

type AudioPlayerProps = {
  src: string;
  title: string;
};

/** Trình phát có sẵn của trình duyệt: phát, dừng, tua và phím tắt đều có sẵn. */
export function AudioPlayer({ src, title }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);

  function pauseOthers() {
    for (const other of document.querySelectorAll("audio")) {
      if (other !== audioRef.current) other.pause();
    }
  }

  function retry() {
    const audio = audioRef.current;
    if (!audio) return;
    setFailed(false);
    // Nút Thử lại sắp biến mất, đưa con trỏ bàn phím về trình phát.
    audio.focus();
    audio.load();
    // Lỗi tải đã được onError báo.
    audio.play().catch(() => {});
  }

  return (
    <div>
      <p className={styles.title}>{title}</p>
      {/* preload="none": khách bấm phát mới tải file. */}
      <audio
        ref={audioRef}
        className={styles.audio}
        src={src}
        controls
        preload="none"
        aria-label={title}
        onPlay={pauseOthers}
        onError={() => setFailed(true)}
      />
      {failed ? (
        <div role="alert" className={styles.error}>
          <p>Không phát được bản thu này. Kiểm tra mạng rồi thử lại.</p>
          <button type="button" className={styles.retry} onClick={retry}>
            Thử lại
          </button>
        </div>
      ) : null}
    </div>
  );
}
