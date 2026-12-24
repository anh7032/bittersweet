"use client";

import { useActionState } from "react";
import type { AuthFormState } from "@/lib/auth";
import { resetPasswordAction } from "../actions";
import styles from "../auth.module.css";

const initialState: AuthFormState = { status: "idle" };

export function ResetPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    resetPasswordAction,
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

      <div className={styles.field}>
        <label htmlFor="reset-password" className={styles.label}>
          Mật khẩu mới
        </label>
        <input
          id="reset-password"
          name="password"
          type="password"
          autoComplete="new-password"
          className={styles.input}
          aria-invalid={errors.password ? "true" : undefined}
          aria-describedby={
            errors.password
              ? "reset-password-error reset-password-hint"
              : "reset-password-hint"
          }
        />
        <p id="reset-password-hint" className={styles.hint}>
          Tối thiểu 8 ký tự.
        </p>
        {errors.password ? (
          <p id="reset-password-error" className={styles.error}>
            {errors.password}
          </p>
        ) : null}
      </div>

      <div className={styles.field}>
        <label htmlFor="reset-confirm" className={styles.label}>
          Nhập lại mật khẩu mới
        </label>
        <input
          id="reset-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          className={styles.input}
          aria-invalid={errors.confirmPassword ? "true" : undefined}
          aria-describedby={
            errors.confirmPassword ? "reset-confirm-error" : undefined
          }
        />
        {errors.confirmPassword ? (
          <p id="reset-confirm-error" className={styles.error}>
            {errors.confirmPassword}
          </p>
        ) : null}
      </div>

      <button type="submit" className={styles.button} disabled={isPending}>
        {isPending ? "Đang đặt lại..." : "Đặt lại mật khẩu"}
      </button>
    </form>
  );
}
