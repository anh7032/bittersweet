"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "./families.module.css";
import { cutoutSrc, FAMILIES } from "@/lib/families";

/** Máy tính: cuộn tới đâu, nhạc cụ trên bục đổi tới đó. Điện thoại: hàng thẻ vuốt ngang. */
export function Families() {
  const [active, setActive] = useState(0);
  const trackRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;
    let previous = -1;
    const update = () => {
      frame = 0;
      const room = track.offsetHeight - window.innerHeight;
      // Không đủ chỗ cuộn là bản điện thoại hoặc khách đã giảm chuyển động.
      if (room < 200) return;
      const progress = -track.getBoundingClientRect().top / room;
      const next = Math.min(
        FAMILIES.length - 1,
        Math.max(0, Math.floor(progress * FAMILIES.length)),
      );
      if (next !== previous) {
        previous = next;
        setActive(next);
      }
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={trackRef} className={styles.track} aria-labelledby="gian-nhac-cu">
      <div className={styles.pinned}>
        <div className={`container ${styles.inner}`}>
          <h2 id="gian-nhac-cu" className={styles.title}>
            Bảy gian nhạc cụ
          </h2>
          <ul className={styles.list}>
            {FAMILIES.map((family, index) => (
              <li
                key={family.slug}
                className={styles.item}
                data-active={index === active || undefined}
              >
                <Link
                  href={`/nhac-cu/${family.slug}`}
                  prefetch={false}
                  className={styles.link}
                  onPointerEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                >
                  <span className={styles.frame}>
                    <Image
                      src={cutoutSrc(family.slug)}
                      alt=""
                      width={family.width}
                      height={family.height}
                      unoptimized
                      loading="lazy"
                      className={styles.image}
                      data-wide={family.width > family.height || undefined}
                    />
                  </span>
                  <span className={styles.name}>{family.name}</span>
                  <span className={styles.blurb}>{family.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
