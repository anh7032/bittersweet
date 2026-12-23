import Image from "next/image";
import styles from "./page.module.css";

export default function Home() {
  return (
    <section className={styles.hero} aria-label="Giới thiệu Bittersweet">
      <div className={`container ${styles.inner}`}>
        <div className={styles.logoWrap}>
          <Image
            src="/brand/logo.svg"
            alt="Bittersweet"
            width={360}
            height={79}
            priority
            className={`${styles.logo} ${styles.logoLight}`}
          />
          <Image
            src="/brand/logo-dark.svg"
            alt="Bittersweet"
            width={360}
            height={79}
            priority
            className={`${styles.logo} ${styles.logoDark}`}
          />
        </div>
        <h1 className={styles.slogan}>Buồn vui gì cũng thành nhạc.</h1>
      </div>
    </section>
  );
}
