"use client";

import type { MouseEvent } from "react";

/** Переводит фокус в `<main>` страницы — за шапку и навигацию. */
export function SkipLink() {
  const skip = (event: MouseEvent<HTMLAnchorElement>) => {
    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;
    event.preventDefault();
    if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
    main.focus({ preventScroll: true });
    main.scrollIntoView();
  };

  return (
    // biome-ignore lint/a11y/useValidAnchor: ссылка пропуска — это навигация по странице, клик лишь находит её `<main>`
    <a href="#main-content" className="skip-link" onClick={skip}>
      Перейти к содержимому
    </a>
  );
}
