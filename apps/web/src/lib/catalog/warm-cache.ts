import { randomUUID } from "node:crypto";
import { logger } from "@stariva/config";
import { withDbRetry } from "@stariva/db";
import { fetchPublishedProducts } from "./products-db";

/**
 * Самопрогрев ISR-кэша каталога при старте пода.
 *
 * Зачем: статические лендинги с `revalidate` пререндерятся во время docker
 * build, где базы нет, и запекаются в деградированном виде («каталог временно
 * недоступен»). Пока запись «свежая» (revalidate секунд с момента сборки),
 * хиты вообще не запускают ревалидацию — просто постучаться недостаточно.
 * Поэтому прогрев инвалидирует записи через внутренний endpoint с
 * revalidatePath: on-demand инвалидация переводит запись в stale независимо
 * от окна свежести. Первый хит после инвалидации поглощает деградированную
 * отдачу и запускает фоновую ревалидацию, второй контрольный проверяет, что
 * маркер деградации исчез.
 *
 * Подов несколько, и кэш у каждого свой, поэтому прогреть их снаружи нельзя —
 * только изнутри, запросом к самому себе. Токен инвалидации — случайный на
 * каждый старт процесса и не покидает его: endpoint отвечает чужим 404.
 *
 * Если ревалидация падает (база и правда лежит), кэш не портится: рендер с
 * ошибкой не записывается, а цикл ждёт восстановления базы и повторяет.
 */

// Статические ISR-лендинги — единственные страницы, которые запекаются в
// деградированном виде при сборке. Остальной каталог либо force-dynamic
// (кэша нет в принципе), либо с generateStaticParams без запечённых страниц
// (первый хит рендерит синхронно и кэширует настоящую страницу).
export const WARM_PATHS = [
  "/novogodnie-ukrasheniya",
  "/naryadi-elku",
  "/obereg-2027",
] as const;

/**
 * Скрытый маркер, который ISR-лендинги вставляют в деградированный рендер
 * (`<span hidden data-catalog-unavailable>`). В рантайме деградированный
 * рендер невозможен — getProductsResult бросает, — поэтому маркер в ответе
 * означает ровно одно: отдан запечённый при сборке артефакт.
 */
export const CATALOG_UNAVAILABLE_MARKER = "data-catalog-unavailable";

/**
 * Токен внутреннего endpoint инвалидации. Прогрев и endpoint живут в одном
 * процессе, поэтому секрет не нужен в env: случайное значение на старт
 * процесса знает только этот процесс.
 */
export const INTERNAL_REVALIDATE_TOKEN = randomUUID();

const STARTUP_GRACE_MS = 3_000;
const SERVER_WAIT_TIMEOUT_MS = 30_000;
const FETCH_TIMEOUT_MS = 15_000;
// Сколько ждём фоновую ревалидацию между поглощающим и контрольным хитом
const REVALIDATION_WAIT_MS = 2_500;
const ROUND_PAUSE_MS = 12_000;
// База может быть недоступна и после старта пода: цикл живёт достаточно
// долго, чтобы дождаться типичного восстановления, но не вечно — после
// дедлайна деградацию поглотит первый органический хит, как раньше.
const WARM_DEADLINE_MS = 10 * 60_000;

const WARMER_AGENT = "stariva-cache-warmer";

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitForServer(origin: string): Promise<boolean> {
  const deadline = Date.now() + SERVER_WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      await fetch(origin, {
        signal: AbortSignal.timeout(2_000),
        headers: { "user-agent": WARMER_AGENT },
      });
      return true;
    } catch {
      await sleep(500);
    }
  }
  return false;
}

/** Каталог читается? Тот же путь кода, что у рендера страниц. */
async function probeCatalog(): Promise<boolean> {
  try {
    await withDbRetry(fetchPublishedProducts);
    return true;
  } catch {
    return false;
  }
}

async function hitPath(origin: string, path: string): Promise<string | null> {
  try {
    const response = await fetch(`${origin}${path}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { "user-agent": WARMER_AGENT },
    });
    // Не-200 (ошибка рендера, перезапуск сервера) не доказывает ни деградацию,
    // ни её отсутствие — считаем путь грязным и повторим в следующем раунде
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

/**
 * On-demand инвалидация ISR-записей через внутренний endpoint. Статус ответа
 * не проверяем: если endpoint не сработал, хиты всё равно запустят
 * ревалидацию по таймеру свежести, просто позже.
 */
async function invalidatePaths(origin: string): Promise<void> {
  try {
    await fetch(`${origin}/api/internal/revalidate-catalog`, {
      method: "POST",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "user-agent": WARMER_AGENT,
        authorization: `Bearer ${INTERNAL_REVALIDATE_TOKEN}`,
      },
    });
  } catch (error) {
    logger.warn("catalog.warm_cache.invalidate_failed", {
      error: String(error),
    });
  }
}

export interface WarmCycleResult {
  /** База читается — ревалидация имеет смысл. */
  catalogUp: boolean;
  /** Пути, где маркер деградации всё ещё виден. */
  dirtyPaths: string[];
}

/**
 * Один раунд прогрева: проба базы, инвалидация, прогрев путей. Вынесен чистой
 * функцией ради тестов: fetch и probe подменяются.
 */
export async function runWarmCycle(
  origin: string,
  deps: {
    probe?: () => Promise<boolean>;
    invalidate?: () => Promise<void>;
    hit?: (path: string) => Promise<string | null>;
    sleepFn?: (ms: number) => Promise<void>;
  } = {},
): Promise<WarmCycleResult> {
  const probe = deps.probe ?? probeCatalog;
  const invalidate = deps.invalidate ?? (() => invalidatePaths(origin));
  const hit = deps.hit ?? ((path: string) => hitPath(origin, path));
  const sleepFn = deps.sleepFn ?? sleep;

  if (!(await probe())) {
    return { catalogUp: false, dirtyPaths: [...WARM_PATHS] };
  }
  await invalidate();
  const dirtyPaths: string[] = [];
  await Promise.all(
    WARM_PATHS.map(async (path) => {
      if ((await hit(path)) === null) {
        dirtyPaths.push(path);
        return;
      }
      await sleepFn(REVALIDATION_WAIT_MS);
      const control = await hit(path);
      if (control === null || control.includes(CATALOG_UNAVAILABLE_MARKER)) {
        dirtyPaths.push(path);
      }
    }),
  );
  return { catalogUp: true, dirtyPaths };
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
    await sleep(STARTUP_GRACE_MS);
    if (!(await waitForServer(origin))) {
      logger.warn("catalog.warm_cache.server_unreachable", { origin });
      return;
    }
    const deadline = Date.now() + WARM_DEADLINE_MS;
    let lastResult: WarmCycleResult | null = null;
    while (Date.now() < deadline) {
      lastResult = await runWarmCycle(origin);
      if (lastResult.catalogUp && lastResult.dirtyPaths.length === 0) {
        logger.info("catalog.warm_cache.done", { paths: WARM_PATHS.length });
        return;
      }
      if (!lastResult.catalogUp) {
        logger.info("catalog.warm_cache.db_down_waiting");
      } else {
        logger.info("catalog.warm_cache.still_dirty", {
          paths: lastResult.dirtyPaths,
        });
      }
      await sleep(ROUND_PAUSE_MS);
    }
    logger.warn("catalog.warm_cache.gave_up", {
      paths: lastResult?.dirtyPaths ?? [...WARM_PATHS],
    });
  })().catch((error) => {
    logger.warn("catalog.warm_cache.error", { error: String(error) });
  });
}
