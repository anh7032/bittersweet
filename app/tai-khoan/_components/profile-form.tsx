"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ProfileField, ProfileState } from "@/lib/checkout";
import { updateProfileAction } from "../actions";
import styles from "../auth.module.css";

type ProfileFormProps = Record<ProfileField, string>;

export function ProfileForm({ name, phone, address }: ProfileFormProps) {
  const [state, dispatch, pending] = useActionState<ProfileState, FormData>(
    updateProfileAction,
    { status: "idle" },
  );
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    formRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [state]);

  function field(key: ProfileField) {
    return {
      id: `ho-so-${key}`,
      name: key,
      className: styles.input,
      "aria-invalid": errors[key] ? true : undefined,
      "aria-describedby": errors[key] ? `loi-ho-so-${key}` : undefined,
    };
  }

  function error(key: ProfileField) {
    return errors[key] ? (
      <p id={`loi-ho-so-${key}`} className={styles.error}>
        {errors[key]}
      </p>
    ) : null;
  }

  return (
    <form
      ref={formRef}
      noValidate
      className={styles.form}
      onSubmit={(event) => {
        // Tự gửi để React không đưa form về giá trị cũ sau khi lưu.
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        if (!pending) startTransition(() => dispatch(formData));
      }}
    >
      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`${styles.alert} ${state.status === "error" ? styles.alertError : styles.alertSuccess}`}
        >
          {state.message}
        </p>
      ) : null}
      <div className={styles.field}>
        <label htmlFor="ho-so-name" className={styles.label}>
          Họ và tên
        </label>
        <input type="text" autoComplete="name" maxLength={100} defaultValue={name} {...field("name")} />
        {error("name")}
      </div>
      <div className={styles.field}>
        <label htmlFor="ho-so-phone" className={styles.label}>
          Số điện thoại
        </label>
        <input type="tel" autoComplete="tel" maxLength={20} defaultValue={phone} {...field("phone")} />
        {error("phone")}
      </div>
      <div className={styles.field}>
        <label htmlFor="ho-so-address" className={styles.label}>
          Địa chỉ nhận hàng
        </label>
        <textarea rows={3} autoComplete="street-address" maxLength={300} defaultValue={address} {...field("address")} />
        {error("address")}
      </div>
      <button type="submit" className={styles.button} disabled={pending}>
        {pending ? "Đang lưu…" : "Lưu thông tin"}
      </button>
    </form>
  );
}
