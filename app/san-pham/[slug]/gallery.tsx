"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import styles from "./product.module.css";
import type { ProductDetailImage } from "@/lib/products";

export function Gallery({ images }: { images: ProductDetailImage[] }) {
  const [index, setIndex] = useState(0);
  const stripRef = useRef<HTMLUListElement>(null);
  const zoomRef = useRef<HTMLDialogElement>(null);
  const current = images[index];

  if (!current) {
    return <div className={styles.noImage}>Chưa có ảnh</div>;
  }

  function show(target: number) {
    const strip = stripRef.current;
    strip?.scrollTo({ left: target * strip.clientWidth });
  }

  return (
    <div className={styles.gallery}>
      {/* Vuốt trên điện thoại; bàn phím dùng nút ảnh nhỏ bên dưới. */}
      <ul
        ref={stripRef}
        className={styles.strip}
        onScroll={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget;
          setIndex(
            Math.min(images.length - 1, Math.round(scrollLeft / clientWidth)),
          );
        }}
      >
        {images.map((image, position) => (
          <li key={image.id} className={styles.slide}>
            <button
              type="button"
              className={styles.zoomButton}
              aria-label={`Phóng to ảnh: ${image.alt}`}
              tabIndex={position === index ? 0 : -1}
              onClick={() => zoomRef.current?.showModal()}
            >
              <Image
                src={image.url}
                alt={image.alt}
                width={1200}
                height={1200}
                unoptimized
                loading={position === 0 ? "eager" : "lazy"}
                className={styles.photo}
              />
            </button>
          </li>
        ))}
      </ul>

      {images.length > 1 ? (
        <ul className={styles.thumbs} aria-label="Chọn ảnh">
          {images.map((image, position) => (
            <li key={image.id}>
              <button
                type="button"
                className={styles.thumb}
                aria-label={`Ảnh ${position + 1} trên ${images.length}`}
                aria-current={position === index ? "true" : undefined}
                onClick={() => show(position)}
              >
                <Image
                  src={image.url}
                  alt=""
                  width={120}
                  height={120}
                  unoptimized
                  loading="lazy"
                  className={styles.photo}
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <p className={styles.credit}>
        Ảnh:{" "}
        {/* Ảnh tiệm tự chụp không có link nguồn. */}
        {/^https?:\/\//i.test(current.sourceUrl) ? (
          <a href={current.sourceUrl} target="_blank" rel="noopener noreferrer">
            {current.author}
          </a>
        ) : (
          current.author
        )}
        , {current.license}
      </p>

      <dialog
        ref={zoomRef}
        className={styles.zoom}
        aria-label={current.alt}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <button
          type="button"
          className={styles.zoomClose}
          onClick={() => zoomRef.current?.close()}
        >
          Đóng
        </button>
        <Image
          src={current.url}
          alt={current.alt}
          width={1600}
          height={1600}
          unoptimized
          loading="lazy"
          className={styles.zoomPhoto}
        />
      </dialog>
    </div>
  );
}
