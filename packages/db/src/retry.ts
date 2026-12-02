/**
 * Ретраи транзиентных ошибок Postgres. В k3s TCP-соединение до базы может
 * умирать молча (conntrack, перезапуск пода, обрыв conntrack-записи при
 * rolling update): первый запрос на мёртвом сокете падает, а ретрай уходит
 * уже по свежему соединению из пула. Ошибки самого SQL (синтаксис, права,
 * отсутствующие таблицы) не транзиентны и не ретраятся.
 */

const TRANSIENT_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EAI_AGAIN",
  // pg/PostgreSQL: сервер сам закрыл соединение (restart, crash, pgbouncer)
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now
  "08000", // connection_exception
  "08003", // connection_does_not_exist
  "08006", // connection_failure
  "53300", // too_many_connections — после перезапуска базы бывает кратковременно
]);

const TRANSIENT_MESSAGE =
  /connection terminated|connection reset|read ETIMEDOUT|connect ETIMEDOUT|timeout|timed out|socket|fetch failed|network|econnreset|econnrefused|terminated unexpectedly|Connection ended|server closed the connection/i;

export function isTransientDbError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; message?: unknown; cause?: unknown };
  if (typeof err.code === "string" && TRANSIENT_CODES.has(err.code)) {
    return true;
  }
  // AggregateError/undici заворачивают первопричину в cause
  if (err.cause && err.cause !== error && isTransientDbError(err.cause)) {
    return true;
  }
  return typeof err.message === "string" && TRANSIENT_MESSAGE.test(err.message);
}

export interface DbRetryOptions {
  /** Всего попыток, включая первую. По умолчанию 3. */
  attempts?: number;
  /** Задержка перед первым ретраем, мс. Дальше — экспоненциально ×3. */
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Выполняет запрос с ретраями транзиентных ошибок. Нетранзиентная ошибка
 * пробрасывается сразу, транзиентная — после исчерпания попыток.
 */
export async function withDbRetry<T>(
  query: () => Promise<T>,
  options: DbRetryOptions = {},
): Promise<T> {
  const { attempts = 3, baseDelayMs = 200, sleep = defaultSleep } = options;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await query();
    } catch (error) {
      lastError = error;
      if (attempt === attempts || !isTransientDbError(error)) {
        throw error;
      }
      await sleep(baseDelayMs * 3 ** (attempt - 1));
    }
  }
  throw lastError;
}
