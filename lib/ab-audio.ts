/** Đổi tiếng trong 20 mili giây: đủ nhanh để không hụt nhịp, đủ chậm để không nghe tiếng "tách". */
const FADE_SECONDS = 0.02;

/** Độ to trung bình của một bản thu. */
export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const value of samples) sum += value * value;
  return Math.sqrt(sum / Math.max(1, samples.length));
}

/** Hạ bản to xuống bằng bản nhỏ, vì tai người hay cho rằng tiếng to hơn là hay hơn. */
export function matchLevels(a: number, b: number): [number, number] {
  if (a === 0 || b === 0) return [1, 1];
  const quieter = Math.min(a, b);
  return [quieter / a, quieter / b];
}

export type AbPlayer = {
  duration: number;
  position: () => number;
  play: (from?: number) => Promise<void>;
  pause: () => Promise<void>;
  select: (index: 0 | 1) => void;
  close: () => void;
};

/**
 * Hai bản luôn chạy cùng lúc trên một đồng hồ, chỉ đổi âm lượng. Nhờ vậy đổi giữa câu không lệch nhịp.
 * `context` phải tạo ngay trong lúc khách bấm, nếu không trình duyệt chặn tiếng.
 */
export async function createAbPlayer(
  context: AudioContext,
  urls: [string, string],
  onEnded: () => void,
): Promise<AbPlayer> {
  const load = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Không tải được bản thu: ${response.status}`);
    return context.decodeAudioData(await response.arrayBuffer());
  };
  const buffers = await Promise.all(urls.map(load));
  const levels = matchLevels(
    loudness(buffers[0].getChannelData(0)),
    loudness(buffers[1].getChannelData(0)),
  );
  const duration = Math.min(buffers[0].duration, buffers[1].duration);

  const gains = buffers.map(() => {
    const gain = context.createGain();
    gain.connect(context.destination);
    return gain;
  });
  gains[0].gain.value = levels[0];
  gains[1].gain.value = 0;

  let sources: AudioBufferSourceNode[] = [];
  /** Giờ của context ứng với giây 0 của bài. */
  let origin = 0;
  let stopped = true;

  function stop() {
    for (const source of sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    sources = [];
    stopped = true;
  }

  const position = () =>
    stopped
      ? 0
      : Math.min(duration, Math.max(0, context.currentTime - origin));

  return {
    duration,
    position,
    async play(from) {
      // Bấm phát sau khi tạm dừng: chạy tiếp đúng chỗ cũ.
      if (from !== undefined || stopped) {
        const offset = Math.min(from ?? 0, duration - 0.05);
        stop();
        const when = context.currentTime + 0.05;
        sources = buffers.map((buffer, index) => {
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(gains[index]);
          source.start(when, offset, duration - offset);
          return source;
        });
        sources[0].onended = () => {
          stop();
          onEnded();
        };
        origin = when - offset;
        stopped = false;
      }
      await context.resume();
    },
    pause: () => context.suspend(),
    select(index) {
      gains.forEach((gain, position) => {
        const { currentTime } = context;
        gain.gain.cancelScheduledValues(currentTime);
        gain.gain.setValueAtTime(gain.gain.value, currentTime);
        gain.gain.linearRampToValueAtTime(
          position === index ? levels[position] : 0,
          currentTime + FADE_SECONDS,
        );
      });
    },
    close() {
      stop();
      void context.close();
    },
  };
}
