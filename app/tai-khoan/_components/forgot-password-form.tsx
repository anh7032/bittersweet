"use client";

import { useActionState } from "react";
import type { AuthFormState } from "@/lib/auth";
import { forgotPasswordAction } from "../actions";
import styles from "../auth.module.css";

const initialState: AuthFormState = { status: "idle" };

export function ForgotPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    forgotPasswordAction,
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
        <label htmlFor="forgot-email" className={styles.label}>
          Email
        </label>
        <input
          id="forgot-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={state.email}
          spellCheck={false}
          placeholder="ban@vidu.com"
          className={styles.input}
          aria-invalid={errors.email ? "true" : undefined}
          aria-describedby={errors.email ? "forgot-email-error" : undefined}
        />
        {errors.email ? (
          <p id="forgot-email-error" className={styles.error}>
            {errors.email}
          </p>
        ) : null}
      </div>

      <button type="submit" className={styles.button} disabled={isPending}>
        {isPending ? "Đang gửi..." : "Gửi liên kết đặt lại mật khẩu"}
      </button>
    </form>
  );
}
