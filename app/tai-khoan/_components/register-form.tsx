"use client";

import { useActionState } from "react";
import type { AuthFormState } from "@/lib/auth";
import { registerAction } from "../actions";
import styles from "../auth.module.css";

const initialState: AuthFormState = { status: "idle" };

export function RegisterForm() {
  const [state, formAction, isPending] = useActionState(
    registerAction,
    initialState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className={styles.form} noValidate>
      {state.status === "error" && state.message ? (
        <p className={styles.alert + " " + styles.alertError} role="alert">
          {state.message}
        </p>
      ) : null}

      {state.status === "success" && state.message ? (
        <p className={styles.alert + " " + styles.alertSuccess} role="status">
          {state.message}
        </p>
      ) : null}

      <div className={styles.field}>
        <label htmlFor="register-email" className={styles.label}>
          Email
        </label>
        <input
          id="register-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={state.email}
          spellCheck={false}
          placeholder="ban@vidu.com"
          className={styles.input}
          aria-invalid={errors.email ? "true" : undefined}
          aria-describedby={errors.email ? "register-email-error" : undefined}
        />
        {errors.email ? (
          <p id="register-email-error" className={styles.error}>
            {errors.email}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor="register-password" className={styles.label}>
          Mật khẩu
        </label>
        <input
          id="register-password"
          name="password"
          type="password"
          autoComplete="new-password"
          className={styles.input}
          aria-invalid={errors.password ? "true" : undefined}
          aria-describedby={
            errors.password
              ? "register-password-error register-password-hint"
              : "register-password-hint"
          }
        />
        <p id="register-password-hint" className={styles.hint}>
          Tối thiểu 8 ký tự.
        </p>
        {errors.password ? (
          <p id="register-password-error" className={styles.error}>
            {errors.password}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor="register-confirm" className={styles.label}>
          Nhập lại mật khẩu
        </label>
        <input
          id="register-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          className={styles.input}
          aria-invalid={errors.confirmPassword ? "true" : undefined}
          aria-describedby={
            errors.confirmPassword ? "register-confirm-error" : undefined
          }
        />
        {errors.confirmPassword ? (
          <p id="register-confirm-error" className={styles.error}>
            {errors.confirmPassword}
          </p>
        ) : null}
      </div>

      <button type="submit" className={styles.button} disabled={isPending}>
        {isPending ? "Đang tạo tài khoản..." : "Tạo tài khoản"}
      </button>
    </form>
  );
}
