"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import styles from "../dat-hang/checkout.module.css";
import { lookupOrderAction } from "./actions";
import type { LookupState } from "@/lib/checkout";

export function LookupForm() {
  const [state, dispatch, pending] = useActionState<LookupState, FormData>(
    lookupOrderAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [state]);

  return (
    <form
      ref={formRef}
      noValidate
      className={`${styles.group} ${styles.lookup}`}
      onSubmit={(event) => {
        // Tự gửi để React không xóa trắng form khi tra không ra.
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        if (!pending) startTransition(() => dispatch(formData));
      }}
    >
      {state.message ? (
        <p role="alert" className={styles.alert}>
          {state.message}
        </p>
      ) : null}
      <div className={styles.field}>
        <label htmlFor="code">Mã đơn</label>
        <input
          id="code"
          name="code"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          className={styles.input}
          aria-invalid={errors.code ? true : undefined}
          aria-describedby={errors.code ? "loi-code" : undefined}
        />
        {errors.code ? (
          <p id="loi-code" className={styles.error}>
            {errors.code}
          </p>
        ) : null}
      </div>
      <div className={styles.field}>
        <label htmlFor="phone">Số điện thoại lúc đặt</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          maxLength={20}
          className={styles.input}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={errors.phone ? "loi-phone" : undefined}
        />
        {errors.phone ? (
          <p id="loi-phone" className={styles.error}>
            {errors.phone}
          </p>
        ) : null}
      </div>
      <button type="submit" className={styles.primaryAction} disabled={pending}>
        {pending ? "Đang tra…" : "Tra cứu"}
      </button>
    </form>
  );
}
