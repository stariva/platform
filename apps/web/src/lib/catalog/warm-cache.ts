import { logger } from "@stariva/config";

/**
 * Самопрогрев ISR-кэша каталога при старте пода.
 *
 * Зачем: страницы каталога пререндерятся во время docker build, где базы нет,
 * и запекаются в деградированном виде («каталог временно недоступен»). Пока
 * первый посетитель не откроет страницу и не дождётся фоновой ревалидации,
 * раздаётся испорченная версия. Подов несколько, и кэш у каждого свой, поэтому
 * прогреть их снаружи нельзя — только изнутри, запросом к самому себе.
 *
 * Хит на устаревшую запись отдаёт stale-контент и запускает фоновую
 * ревалидацию — то есть один само-запрос поглощает деградированную отдачу,
 * которая иначе досталась бы посетителю. Если ревалидация падает (база и
 * правда лежит), кэш не портится: рендер с ошибкой не записывается.
 */

// Основные входы сезонного и постоянного трафика. Длинный хвост категорий
// не греем: там деградация умирает с первым органическим хитом.
const WARM_PATHS = [
  "/",
  "/catalog",
  "/catalog/v-nalichii",
  "/novogodnie-ukrasheniya",
  "/nabor-elka",
  "/naryadi-elku",
  "/elka-makrame",
  "/elka-makrame-na-stenu",
  "/gnomy",
  "/obereg-2027",
];

const STARTUP_GRACE_MS = 3_000;
const SERVER_WAIT_TIMEOUT_MS = 30_000;
const FETCH_TIMEOUT_MS = 15_000;

async function waitForServer(origin: string): Promise<boolean> {
  const deadline = Date.now() + SERVER_WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      await fetch(origin, {
        signal: AbortSignal.timeout(2_000),
        // Сам запрос-проба тоже работает прогревом главной
      });
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  return false;
}

async function warmPath(origin: string, path: string): Promise<void> {
  try {
    await fetch(`${origin}${path}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        // Прогрев не должен считаться вебвизором/аналитикой как визит
        "user-agent": "stariva-cache-warmer",
      },
    });
  } catch (error) {
    logger.warn("catalog.warm_cache.failed", { path, error: String(error) });
  }
}

/**
 * Запускает прогрев в фоне. Вызывается из instrumentation register(), ждать
 * нельзя: сервер в этот момент ещё не слушает порт.
 */
export function warmCatalogCacheInBackground(): void {
  if (
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PHASE === "phase-production-build"
  ) {
    return;
  }
  const port = process.env.PORT ?? "3000";
  const origin = `http://127.0.0.1:${port}`;
  void (async () => {
    await new Promise((resolve) => setTimeout(resolve, STARTUP_GRACE_MS));
    if (!(await waitForServer(origin))) {
      logger.warn("catalog.warm_cache.server_unreachable", { origin });
      return;
    }
    for (const path of WARM_PATHS) {
      await warmPath(origin, path);
    }
    logger.info("catalog.warm_cache.done", { paths: WARM_PATHS.length });
  })().catch((error) => {
    logger.warn("catalog.warm_cache.error", { error: String(error) });
  });
}
