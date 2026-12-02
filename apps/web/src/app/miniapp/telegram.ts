"use client";

import { EMBEDDED_FRAME_HEADER } from "@/lib/auth/embedded-frame";

/** Минимальная типизация официального Telegram WebApp API, которое использует миниапп. */
export interface TelegramWebApp {
  initData: string;
  version?: string;
  colorScheme?: "light" | "dark";
  themeParams?: Record<string, string | undefined>;
  isVersionAtLeast?: (version: string) => boolean;
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred?: (
      style: "light" | "medium" | "heavy" | "rigid" | "soft",
    ) => void;
    notificationOccurred?: (type: "error" | "success" | "warning") => void;
    selectionChanged?: () => void;
  };
  BackButton?: {
    show?: () => void;
    hide?: () => void;
    onClick?: (callback: () => void) => void;
    offClick?: (callback: () => void) => void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const TELEGRAM_READY_EVENT = "stariva:telegram-ready";

export function telegramWebApp(): TelegramWebApp | null {
  return typeof window === "undefined"
    ? null
    : (window.Telegram?.WebApp ?? null);
}

/** Telegram требует вызвать ready; expand убирает «полуэкранную» высоту. */
export function initializeTelegramMiniApp() {
  const app = telegramWebApp();
  if (!app) return;
  app.ready?.();
  app.expand?.();
  if (app.isVersionAtLeast?.("7.7")) app.disableVerticalSwipes?.();
  const dark = app.colorScheme === "dark";
  // До 6.9 setHeaderColor принимает только ключ цвета темы, а на hex бросает
  if (app.isVersionAtLeast?.("6.9")) {
    app.setHeaderColor?.(dark ? "#211d19" : "#faf7f2");
  }
  if (app.isVersionAtLeast?.("6.1")) {
    app.setBackgroundColor?.(dark ? "#211d19" : "#faf7f2");
  }
  document.documentElement.classList.toggle("telegram-dark", dark);
  window.dispatchEvent(new Event(TELEGRAM_READY_EVENT));
}

export function telegramHaptic(
  kind: "light" | "medium" | "success" | "error" = "light",
) {
  const haptics = telegramWebApp()?.HapticFeedback;
  if (kind === "success" || kind === "error")
    haptics?.notificationOccurred?.(kind);
  else haptics?.impactOccurred?.(kind);
}

/** Внешние ссылки из Telegram открываем системным браузером, чтобы не уводить просмотр. */
export function openExternal(url: string) {
  const app = telegramWebApp();
  if (app?.openLink) app.openLink(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}

/** Подключает нативную кнопку «Назад» Telegram, пока активен экран. */
export function bindTelegramBack(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  let disposed = false;
  let bound = false;
  let unbind = () => {};

  const bind = () => {
    if (disposed || bound) return;
    const button = telegramWebApp()?.BackButton;
    if (!button) return;
    button.onClick?.(callback);
    button.show?.();
    bound = true;
    unbind = () => {
      button.offClick?.(callback);
      button.hide?.();
    };
  };

  bind();
  if (!bound) window.addEventListener(TELEGRAM_READY_EVENT, bind);
  return () => {
    disposed = true;
    window.removeEventListener(TELEGRAM_READY_EVENT, bind);
    if (bound) unbind();
  };
}

/** Страница открыта во фрейме (Telegram Web), а не верхним окном. */
export function isEmbeddedFrame(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** Заголовки запроса к /api/auth: во фрейме сервер выдаст разделённую cookie. */
export function embeddedFrameHeaders(): Record<string, string> {
  return isEmbeddedFrame() ? { [EMBEDDED_FRAME_HEADER]: "1" } : {};
}
