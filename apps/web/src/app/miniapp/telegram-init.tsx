"use client";

import { useEffect } from "react";
import { initializeTelegramMiniApp } from "./telegram";

const TELEGRAM_SCRIPT = "https://telegram.org/js/telegram-web-app.js";

/**
 * Загружает официальный bridge Telegram и переводит страницу в режим Mini App.
 * В обычном браузере всё тихо продолжает работать как мобильная страница.
 */
export function TelegramMiniAppInit() {
  useEffect(() => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TELEGRAM_SCRIPT}"]`,
    );
    if (existing) {
      initializeTelegramMiniApp();
      return;
    }
    const script = document.createElement("script");
    script.src = TELEGRAM_SCRIPT;
    script.async = true;
    script.onload = initializeTelegramMiniApp;
    document.head.appendChild(script);
    // Если скрипт уже был в cache или Telegram подложил объект сам — инициализируем сразу
    initializeTelegramMiniApp();
    return () => document.documentElement.classList.remove("telegram-dark");
  }, []);
  return null;
}
