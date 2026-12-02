/**
 * Аналитические cookie (Яндекс.Метрика) — модель opt-out.
 * Счётчик работает по умолчанию и отключается, только если посетитель
 * нажал «Отказаться» в cookie-баннере.
 */
const STORAGE_KEY = "stariva:cookie-consent";
export const COOKIE_CONSENT_EVENT = "stariva:cookie-consent";
export const COOKIE_SETTINGS_EVENT = "stariva:cookie-settings";

/**
 * Отказ дублируется в cookie, чтобы его видел сервер: с ней ClientID Метрики
 * не сохраняется в заказ и не уходит в офлайн-конверсии.
 */
export const ANALYTICS_OPT_OUT_COOKIE = "stariva_no_analytics";

export type CookieChoice = "granted" | "denied";

let memoryChoice: CookieChoice | null = null;

export function getCookieChoice(): CookieChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "granted" || raw === "denied") return raw;
  } catch {
    /* storage blocked — fall back to memory */
  }
  return memoryChoice;
}

export function hasAnalyticsConsent(): boolean {
  return getCookieChoice() !== "denied";
}

/** Переносит выбор в cookie для сервера (и для отказов, сделанных до неё). */
export function syncOptOutCookie(choice: CookieChoice | null) {
  if (choice === null) return;
  const maxAge = choice === "denied" ? 400 * 24 * 60 * 60 : 0;
  // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API есть не во всех браузерах
  document.cookie = `${ANALYTICS_OPT_OUT_COOKIE}=1; Max-Age=${maxAge}; path=/; SameSite=Lax`;
}

export function setCookieChoice(choice: CookieChoice) {
  memoryChoice = choice;
  syncOptOutCookie(choice);
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    /* memory fallback */
  }
  window.dispatchEvent(
    new CustomEvent(COOKIE_CONSENT_EVENT, { detail: choice }),
  );
}

/** Открыть баннер повторно (ссылка «Настройки cookie» в подвале). */
export function openCookieSettings() {
  window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
}
