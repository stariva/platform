import { logger } from "@stariva/config";
import { and, db, eq, lte, sql } from "@stariva/db";
import { createDatabase } from "@stariva/db/client";
import { ozonPickupPoints } from "@stariva/db/schema";
import { z } from "zod";
import { OZON_PVZ_SYNC_TIMEOUTS } from "../contract/jobs";
import {
  getOzonDeliveryAccessToken,
  invalidateOzonDeliveryAccessToken,
} from "./ozon-delivery-auth";
import { ozonFetch } from "./ozon-fetch";

// Seller API («Ozon Доставка для продавцов») живёт на api-seller.ozon.ru —
// тот же хост и тот же OAuth-токен, что у чекаута витрины. api.ozon.ru —
// витринный хост за антиботом: оттуда любой серверный запрос возвращается
// 403 с JS-challenge, который вне браузера не пройти.
const OZON_SELLER_API_URL = "https://api-seller.ozon.ru";
const DB_TIMEOUT_MS = 5_000;
// Список точек по всей стране — один ответ на десятки тысяч элементов.
const LIST_TIMEOUT_MS = 90_000;
const INFO_TIMEOUT_MS = 30_000;
// point/info принимает максимум 100 map_point_id за запрос.
const INFO_BATCH_SIZE = 100;
// Пунктов десятки тысяч — последовательно подробности не выкачать даже
// за час, поэтому батчи идут параллельно с умеренной конкуренцией.
const INFO_CONCURRENCY = 8;
const INFO_BATCH_ATTEMPTS = 5;
const MAX_RETRY_DELAY_MS = 8_000;
const syncDb = createDatabase("node", {
  connectionTimeoutMillis: DB_TIMEOUT_MS,
});

export interface OzonPvzSyncResult {
  configured: boolean;
  upserted: number;
  deactivated: number;
}

interface PointLocation {
  id: number;
  coordinate?: { lat: number; long: number };
}

// Проверяем оболочку, сохраняя ссылку на исходный массив. Полная схема
// массива создала бы вторую копию десятков тысяч записей.
const pointListResponseSchema = z.object({
  points: z.custom<unknown[]>(Array.isArray),
});

const pointLocationSchema = z.object({
  map_point_id: z.number().int().positive(),
  coordinate: z
    .object({ lat: z.number(), long: z.number() })
    .optional()
    .catch(undefined),
});

function parsePointLocations(points: unknown[]): PointLocation[] {
  const locations: PointLocation[] = [];
  for (const raw of points) {
    const point = pointLocationSchema.safeParse(raw);
    if (!point.success) {
      throw new Error("ozon_delivery_pvz_bad_list_response");
    }
    locations.push({
      id: point.data.map_point_id,
      coordinate: point.data.coordinate,
    });
  }
  return locations;
}

// Ozon помечает поля point/info как необязательные, а на реальных данных
// часть приходит пустыми — схема мягкая, один кривой пункт не должен
// ронять весь ответ. Зеркало point-info.ts из apps/web.
const pointInfoSchema = z
  .object({
    enabled: z.boolean().optional().nullable(),
    delivery_method: z
      .object({
        map_point_id: z.coerce.number().int().positive(),
        address: z.string().optional().nullable(),
        address_details: z
          .object({
            city: z.string().optional().nullable(),
            region: z.string().optional().nullable(),
            street: z.string().optional().nullable(),
            house: z.string().optional().nullable(),
          })
          .passthrough()
          .optional()
          .nullable(),
        coordinates: z
          .object({ lat: z.number(), long: z.number() })
          .passthrough()
          .optional()
          .nullable(),
        delivery_type: z
          .object({
            id: z.number().optional().nullable(),
            name: z.string().optional().nullable(),
          })
          .passthrough()
          .optional()
          .nullable(),
        description: z.string().optional().nullable(),
        holidays: z
          .array(z.object({ begin: z.string(), end: z.string() }).passthrough())
          .optional()
          .nullable(),
        images: z.array(z.string()).optional().nullable(),
        name: z.string().optional().nullable(),
        pvz_rating: z.number().optional().nullable(),
        storage_period: z.number().optional().nullable(),
        working_hours: z
          .array(
            z
              .object({
                date: z.string(),
                periods: z
                  .array(
                    z
                      .object({
                        min: z
                          .object({
                            hours: z.number().optional(),
                            minutes: z.number().optional(),
                          })
                          .passthrough(),
                        max: z
                          .object({
                            hours: z.number().optional(),
                            minutes: z.number().optional(),
                          })
                          .passthrough(),
                      })
                      .passthrough(),
                  )
                  .optional()
                  .nullable(),
              })
              .passthrough(),
          )
          .optional()
          .nullable(),
      })
      .passthrough(),
  })
  .passthrough();

type PointInfo = z.infer<typeof pointInfoSchema>;

const pointInfoResponseSchema = z
  .object({ points: z.array(pointInfoSchema) })
  .passthrough();

export { isOzonDeliveryConfigured } from "./ozon-delivery-auth";

function postJson(
  path: string,
  accessToken: string,
  body: unknown,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<Response> {
  return ozonFetch(`${OZON_SELLER_API_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]),
  });
}

async function ensureOk(res: Response, accessToken: string): Promise<void> {
  if (res.ok) return;
  if (res.status === 401) invalidateOzonDeliveryAccessToken(accessToken);
  const detail = (await res.text().catch(() => "")).slice(0, 500);
  throw new Error(`ozon_delivery_pvz_request_failed_${res.status}: ${detail}`);
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(finish, ms);
    function finish() {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }
    function onAbort() {
      clearTimeout(timeout);
      signal.removeEventListener("abort", onAbort);
      reject(signal.reason);
    }
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function retryAfterMs(res: Response): number | null {
  const value = res.headers.get("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

function retryDelayMs(attempt: number, retryAfter: number | null): number {
  const exponential = Math.min(MAX_RETRY_DELAY_MS, 500 * 2 ** (attempt + 1));
  const base =
    retryAfter === null
      ? exponential
      : Math.min(MAX_RETRY_DELAY_MS, retryAfter);
  return base + Math.floor(Math.random() * 250);
}

/** Все точки выдачи страны одним запросом: id и координаты, без адресов. */
async function fetchPickupPointLocations(
  accessToken: string,
  signal: AbortSignal,
): Promise<PointLocation[]> {
  const res = await postJson(
    "/v1/delivery/point/list",
    accessToken,
    {},
    LIST_TIMEOUT_MS,
    signal,
  );
  await ensureOk(res, accessToken);
  const payload = pointListResponseSchema.safeParse(await res.json());
  if (!payload.success) {
    throw new Error("ozon_delivery_pvz_bad_list_response");
  }
  return parsePointLocations(payload.data.points);
}

async function fetchPointInfoBatch(
  ids: number[],
  accessToken: string,
  signal: AbortSignal,
): Promise<PointInfo[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < INFO_BATCH_ATTEMPTS; attempt++) {
    signal.throwIfAborted();
    let res: Response;
    try {
      res = await postJson(
        "/v1/delivery/point/info",
        accessToken,
        { map_point_ids: ids },
        INFO_TIMEOUT_MS,
        signal,
      );
    } catch (error) {
      // Отмена — не повод для повтора, остальные сетевые сбои — повод
      if (signal.aborted) throw error;
      lastError = error;
      if (attempt + 1 < INFO_BATCH_ATTEMPTS) {
        await sleep(retryDelayMs(attempt, null), signal);
      }
      continue;
    }
    // 429 и 5xx — временные, повторяем; остальные статусы осмысленные
    if (
      !res.ok &&
      (res.status === 429 || res.status >= 500) &&
      attempt + 1 < INFO_BATCH_ATTEMPTS
    ) {
      const delay = retryDelayMs(
        attempt,
        res.status === 429 ? retryAfterMs(res) : null,
      );
      await res.arrayBuffer().catch(() => {});
      await sleep(delay, signal);
      continue;
    }
    await ensureOk(res, accessToken);
    return pointInfoResponseSchema.parse(await res.json()).points;
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(
        `ozon_delivery_pvz_request_failed_network: ${String(lastError)}`,
      );
}

/**
 * Подробности идут пачками по 100 id с ограниченной конкуренцией и сразу
 * пишутся в БД. Накопление всех point/info в памяти раздувает под на
 * сотни мегабайт и заканчивается 502 от ingress при OOM/restart. Сбой любой
 * пачки валит синк до финальной деактивации: уже записанные upsert'ы
 * безопасны, а пункты не будет ошибочно помечены закрытыми.
 */
async function fetchAndUpsertPointInfos(
  ids: number[],
  accessToken: string,
  signal: AbortSignal,
  coordsById: Map<number, { lat: number; long: number }>,
  syncedAt: Date,
): Promise<{ infoCount: number; usableCount: number; upserted: number }> {
  const abort = new AbortController();
  const workerSignal = AbortSignal.any([signal, abort.signal]);
  const validIds = new Set(ids);
  const seen = new Set<string>();
  const batchesTotal = Math.ceil(ids.length / INFO_BATCH_SIZE);
  let batchesDone = 0;
  let cursor = 0;
  let infoCount = 0;
  let usableCount = 0;
  let upserted = 0;

  async function worker(): Promise<void> {
    while (cursor < ids.length) {
      workerSignal.throwIfAborted();
      const batch = ids.slice(cursor, cursor + INFO_BATCH_SIZE);
      cursor += INFO_BATCH_SIZE;
      if (batch.length === 0) return;

      const infos = await fetchPointInfoBatch(batch, accessToken, workerSignal);
      infoCount += infos.length;
      const rows: NonNullable<ReturnType<typeof mapToInsert>>[] = [];
      for (const info of infos) {
        const id = info.delivery_method.map_point_id;
        const key = String(id);
        if (!validIds.has(id) || seen.has(key)) continue;
        seen.add(key);
        const mapped = mapToInsert(info, coordsById.get(id), syncedAt);
        if (mapped) rows.push(mapped);
      }
      if (rows.length > 0) {
        workerSignal.throwIfAborted();
        usableCount += rows.length;
        const written = await upsertPickupPointRows(rows, workerSignal);
        upserted += written;
      }

      batchesDone += 1;
      if (batchesDone % 25 === 0) {
        logger.info("ozon.pvz.sync_progress", {
          batchesDone,
          batchesTotal,
          upserted,
        });
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: INFO_CONCURRENCY }, () => worker()));
  } catch (error) {
    // Не даём остальным воркерам продолжать запись после первой ошибки:
    // иначе процесс держит фоновые fetch/upsert уже после ответа клиенту.
    abort.abort(error);
    throw error;
  }
  return { infoCount, usableCount, upserted };
}

/** Маппинг point/info Ozon в строку БД; координаты добираются из point/list. */
function mapToInsert(
  info: PointInfo,
  fallback: { lat: number; long: number } | undefined,
  now: Date,
): {
  id: string;
  name: string;
  address: string;
  city: string | null;
  lat: number;
  lon: number;
  workingHours: unknown;
  meta: unknown;
  isActive: boolean;
  syncedAt: Date;
} | null {
  const point = info.delivery_method;
  const lat = point.coordinates?.lat ?? fallback?.lat;
  const lon = point.coordinates?.long ?? fallback?.long;
  if (lat == null || lon == null) return null;

  const address =
    point.address?.trim() ||
    [point.address_details?.city, point.address_details?.street]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(", ");
  if (!address) return null;

  const clean = (value: string | null | undefined) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : undefined;
  };
  const meta: Record<string, unknown> = {};
  if (clean(point.delivery_type?.name)) meta.type = point.delivery_type?.name;
  if (clean(point.description)) meta.description = point.description;
  const addressDetails = {
    city: clean(point.address_details?.city),
    region: clean(point.address_details?.region),
    street: clean(point.address_details?.street),
    house: clean(point.address_details?.house),
  };
  if (Object.values(addressDetails).some(Boolean)) {
    meta.addressDetails = Object.fromEntries(
      Object.entries(addressDetails).filter(([, value]) => value),
    );
  }
  if (point.holidays?.length) meta.holidays = point.holidays;
  if (point.images?.length) meta.images = point.images;
  if (point.pvz_rating && point.pvz_rating > 0 && point.pvz_rating <= 5) {
    meta.rating = point.pvz_rating;
  }
  if (
    point.storage_period &&
    point.storage_period > 0 &&
    point.storage_period <= 60
  ) {
    meta.storageDays = point.storage_period;
  }

  return {
    id: String(point.map_point_id),
    name: clean(point.name) ?? address,
    address,
    city: clean(point.address_details?.city) ?? null,
    lat,
    lon,
    workingHours: point.working_hours ?? null,
    meta: Object.keys(meta).length > 0 ? meta : null,
    isActive: info.enabled !== false,
    syncedAt: now,
  };
}

/** Синхронизирует список ПВЗ Ozon Доставки в локальную БД. */
export async function syncOzonPickupPoints(
  requestSignal?: AbortSignal,
): Promise<OzonPvzSyncResult> {
  const deadline = AbortSignal.timeout(OZON_PVZ_SYNC_TIMEOUTS.serverMs);
  const signal = requestSignal
    ? AbortSignal.any([requestSignal, deadline])
    : deadline;
  signal.throwIfAborted();

  // Ротация refresh_token живёт в отдельной короткой транзакции с
  // advisory lock и сохраняется даже при сбое последующей загрузки.
  const accessToken = await getOzonDeliveryAccessToken();
  signal.throwIfAborted();

  // HTTP-фаза идёт без долгой интерактивной транзакции: выкачка занимает
  // минуты, а обрыв соединения с БД на всё это время нам не нужен. Частичные
  // upsert идемпотентны; деактивация запускается только после полной выгрузки.
  const syncedAt = new Date();
  const locations = await fetchPickupPointLocations(accessToken, signal);
  const coordsById = new Map(
    locations.flatMap((point) =>
      point.coordinate
        ? [
            [
              point.id,
              { lat: point.coordinate.lat, long: point.coordinate.long },
            ] as const,
          ]
        : [],
    ),
  );
  // Дубли id в ответе Ozon недопустимы: одинаковый id в двух батчах upsert
  // роняет весь INSERT (ON CONFLICT не может затронуть строку дважды).
  const uniqueIds = [...new Set(locations.map((point) => point.id))];
  const freshIds = uniqueIds.map(String);

  const { infoCount, usableCount, upserted } = await fetchAndUpsertPointInfos(
    uniqueIds,
    accessToken,
    signal,
    coordsById,
    syncedAt,
  );

  signal.throwIfAborted();
  // Не деактивируем кэш, если ответ не содержит ни одной пригодной записи.
  if (usableCount === 0) {
    logger.warn("ozon.pvz.sync_empty", {
      locations: locations.length,
      infos: infoCount,
    });
    return { configured: true, upserted: 0, deactivated: 0 };
  }

  const deactivated = await deactivateMissingPickupPoints(
    signal,
    freshIds,
    syncedAt,
  );

  const result = { configured: true, upserted, deactivated };
  logger.info("ozon.pvz.synced", {
    upserted: result.upserted,
    deactivated: result.deactivated,
  });
  return result;
}

function excluded(column: { name: string }) {
  return sql.raw(`excluded."${column.name.replace(/"/g, '""')}"`);
}

/**
 * Одна пачка point/info — до 100 строк, поэтому не упираемся в лимит
 * параметров Neon и не держим в памяти следующие пачки. Если два прогона всё
 * же пересеклись, старший syncedAt не даёт старому прогону перезаписать
 * более свежие данные.
 */
async function upsertPickupPointRows(
  rows: NonNullable<ReturnType<typeof mapToInsert>>[],
  signal: AbortSignal,
): Promise<number> {
  return syncDb.transaction(async (tx) => {
    signal.throwIfAborted();
    await tx.execute(
      sql`select set_config('statement_timeout', ${String(DB_TIMEOUT_MS)}, true)`,
    );
    signal.throwIfAborted();
    const upserted = await tx
      .insert(ozonPickupPoints)
      .values(rows)
      .onConflictDoUpdate({
        target: ozonPickupPoints.id,
        setWhere: sql`${excluded(ozonPickupPoints.syncedAt)} >= ${ozonPickupPoints.syncedAt}`,
        set: {
          name: excluded(ozonPickupPoints.name),
          address: excluded(ozonPickupPoints.address),
          city: excluded(ozonPickupPoints.city),
          lat: excluded(ozonPickupPoints.lat),
          lon: excluded(ozonPickupPoints.lon),
          workingHours: excluded(ozonPickupPoints.workingHours),
          meta: excluded(ozonPickupPoints.meta),
          isActive: excluded(ozonPickupPoints.isActive),
          syncedAt: excluded(ozonPickupPoints.syncedAt),
        },
      })
      .returning({ id: ozonPickupPoints.id });
    return upserted.length;
  });
}

/**
 * Финальная деактивация — короткая транзакция под advisory lock. Строки,
 * обновлённые более поздним прогоном, старый прогон не деактивирует: иначе
 * пересекающиеся retry могли бы скрыть пункт, появившийся уже после старта
 * старого snapshot'а.
 */
async function deactivateMissingPickupPoints(
  signal: AbortSignal,
  freshIds: string[],
  syncedAt: Date,
): Promise<number> {
  return syncDb.transaction(async (tx) => {
    signal.throwIfAborted();
    // Лимит для каждого SQL-запроса, включая ожидание блокировок при записи.
    await tx.execute(sql`select
      set_config('statement_timeout', ${String(DB_TIMEOUT_MS)}, true),
      set_config('idle_in_transaction_session_timeout', ${String(OZON_PVZ_SYNC_TIMEOUTS.clientMs)}, true)`);
    const lock = await tx.execute<{ acquired: boolean }>(
      sql`select pg_try_advisory_xact_lock(hashtextextended('ozon-pvz-sync', 0)) as acquired`,
    );
    signal.throwIfAborted();
    if (!lock.rows[0]?.acquired) throw new Error("ozon_pvz_sync_in_progress");

    const deactivated = await tx
      .update(ozonPickupPoints)
      .set({ isActive: false, syncedAt })
      .where(
        and(
          eq(ozonPickupPoints.isActive, true),
          lte(ozonPickupPoints.syncedAt, syncedAt),
          sql`not exists (
            select 1
            from unnest(${sql.param(freshIds)}::text[]) as fresh(id)
            where fresh.id = ${ozonPickupPoints.id}
          )`,
        ),
      )
      .returning({ id: ozonPickupPoints.id });

    signal.throwIfAborted();
    return deactivated.length;
  });
}

/** Все активные ПВЗ из локального кэша. */
export async function getPickupPointsFromCache(): Promise<
  (typeof ozonPickupPoints.$inferSelect)[]
> {
  return db
    .select()
    .from(ozonPickupPoints)
    .where(eq(ozonPickupPoints.isActive, true));
}

/** ПВЗ по ID из кэша; `null` если не найден. */
export async function getPickupPointById(
  id: string,
): Promise<typeof ozonPickupPoints.$inferSelect | null> {
  const rows = await db
    .select()
    .from(ozonPickupPoints)
    .where(eq(ozonPickupPoints.id, id))
    .limit(1);
  return rows[0] ?? null;
}
