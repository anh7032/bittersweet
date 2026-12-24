"use client";

import { useActionState } from "react";
import type { AuthFormState } from "@/lib/auth";
import { loginAction } from "../actions";
import styles from "../auth.module.css";

const initialState: AuthFormState = { status: "idle" };

type LoginFormProps = {
  next: string;
};

export function LoginForm({ next }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className={styles.form} noValidate>
      <input type="hidden" name="next" value={next} />

      {state.status === "error" && state.message ? (
        <p className={styles.alert + " " + styles.alertError} role="alert">
          {state.message}
        </p>
      ) : null}

      <div className={styles.field}>
        <label htmlFor="login-email" className={styles.label}>
          Email
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={state.email}
          spellCheck={false}
          placeholder="ban@vidu.com"
          className={styles.input}
          aria-invalid={errors.email ? "true" : undefined}
          aria-describedby={errors.email ? "login-email-error" : undefined}
        />
        {errors.email ? (
          <p id="login-email-error" className={styles.error}>
            {errors.email}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor="login-password" className={styles.label}>
          Mật khẩu
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          className={styles.input}
          aria-invalid={errors.password ? "true" : undefined}
          aria-describedby={errors.password ? "login-password-error" : undefined}
        />
        {errors.password ? (
          <p id="login-password-error" className={styles.error}>
            {errors.password}
          </p>
        ) : null}
      </div>

      <button type="submit" className={styles.button} disabled={isPending}>
        {isPending ? "Đang đăng nhập..." : "Đăng nhập"}
      </button>
    </form>
  );
}
