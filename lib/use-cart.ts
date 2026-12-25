"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseCart, type CartItem } from "./cart";

const STORAGE_KEY = "bittersweet-gio-hang";
const CHANGE_EVENT = "bittersweet-gio-hang";

function readRaw(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Trả về false khi trình duyệt chặn lưu dữ liệu. */
export function saveCart(items: CartItem[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return true;
}

function subscribe(onChange: () => void) {
  // "storage" báo khi giỏ đổi ở tab khác, sự kiện riêng báo trong cùng tab.
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** null khi trang vừa dựng ở server, chưa đọc được giỏ. */
export function useCart(): CartItem[] | null {
  const raw = useSyncExternalStore<string | null>(
    subscribe,
    readRaw,
    () => null,
  );
  return useMemo(() => (raw === null ? null : parseCart(raw)), [raw]);
}
