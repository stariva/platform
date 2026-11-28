import { logger } from "@stariva/config";
import { and, type Database, db, eq, sql } from "@stariva/db";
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
const INFO_BATCH_ATTEMPTS = 3;
const syncDb = createDatabase("node", {
  connectionTimeoutMillis: DB_TIMEOUT_MS,
});

export interface OzonPvzSyncResult {
  configured: boolean;
  upserted: number;
  deactivated: number;
}

// point/list отдаёт только id и координаты, без пагинации и адресов.
const pointLocationSchema = z
  .object({
    map_point_id: z.number().int().positive(),
    coordinate: z
      .object({ lat: z.number(), long: z.number() })
      .passthrough()
      .optional()
      .nullable(),
  })
  .passthrough();

const pointListResponseSchema = z
  .object({ points: z.array(pointLocationSchema) })
  .passthrough();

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

/** Все точки выдачи страны одним запросом: id и координаты, без адресов. */
async function fetchPickupPointLocations(
  accessToken: string,
  signal: AbortSignal,
): Promise<z.infer<typeof pointLocationSchema>[]> {
  const res = await postJson(
    "/v1/delivery/point/list",
    accessToken,
    {},
    LIST_TIMEOUT_MS,
    signal,
  );
  await ensureOk(res, accessToken);
  return pointListResponseSchema.parse(await res.json()).points;
}

async function fetchPointInfoBatch(
  ids: number[],
  accessToken: string,
  signal: AbortSignal,
): Promise<PointInfo[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < INFO_BATCH_ATTEMPTS; attempt++) {
    signal.throwIfAborted();
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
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
      continue;
    }
    // 429 и 5xx — временные, повторяем; остальные статусы осмысленные
    if (
      !res.ok &&
      (res.status === 429 || res.status >= 500) &&
      attempt + 1 < INFO_BATCH_ATTEMPTS
    ) {
      await res.arrayBuffer().catch(() => {});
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
 * Подробности всех пунктов пачками по 100 id с ограниченной конкуренцией.
 * Сбой любой пачки валит весь синк: иначе её пункты ошибочно деактивировались
 * бы как исчезнувшие из ответа Ozon.
 */
async function fetchPointInfos(
  ids: number[],
  accessToken: string,
  signal: AbortSignal,
): Promise<PointInfo[]> {
  const all: PointInfo[] = [];
  let cursor = 0;
  async function worker(): Promise<void> {
    while (cursor < ids.length) {
      signal.throwIfAborted();
      const batch = ids.slice(cursor, cursor + INFO_BATCH_SIZE);
      cursor += INFO_BATCH_SIZE;
      if (batch.length === 0) return;
      all.push(...(await fetchPointInfoBatch(batch, accessToken, signal)));
    }
  }
  await Promise.all(Array.from({ length: INFO_CONCURRENCY }, () => worker()));
  return all;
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

  // HTTP-фаза идёт без транзакции: выкачка подробностей о десятках тысяч
  // пунктов занимает минуты, держать ради неё интерактивную транзакцию —
  // лишний риск обрыва соединения с Neon. Advisory lock ниже всё равно не
  // пускает параллельные записи; совпавшие загрузки просто отвалятся на нём.
  const locations = await fetchPickupPointLocations(accessToken, signal);
  const coordsById = new Map(
    locations.flatMap((point) =>
      point.coordinate
        ? [
            [
              point.map_point_id,
              { lat: point.coordinate.lat, long: point.coordinate.long },
            ] as const,
          ]
        : [],
    ),
  );
  // Дубли id в ответе Ozon недопустимы: одинаковый id в двух батчах upsert
  // роняет весь INSERT (ON CONFLICT не может затронуть строку дважды).
  const uniqueIds = [
    ...new Set(locations.map((point) => point.map_point_id)),
  ];
  const freshIds = uniqueIds.map(String);
  const infos = await fetchPointInfos(uniqueIds, accessToken, signal);

  const now = new Date();
  const seen = new Set<string>();
  const toUpsert = infos.flatMap((info) => {
    const mapped = mapToInsert(
      info,
      coordsById.get(info.delivery_method.map_point_id),
      now,
    );
    if (!mapped || seen.has(mapped.id)) return [];
    seen.add(mapped.id);
    return [mapped];
  });

  signal.throwIfAborted();
  // Не деактивируем кэш, если ответ не содержит ни одной пригодной записи.
  if (toUpsert.length === 0) {
    logger.warn("ozon.pvz.sync_empty", {
      locations: locations.length,
      infos: infos.length,
    });
    return { configured: true, upserted: 0, deactivated: 0 };
  }

  const result = await syncDb.transaction(async (tx) => {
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

    return updatePickupPoints(tx, signal, toUpsert, freshIds);
  });

  logger.info("ozon.pvz.synced", {
    upserted: result.upserted,
    deactivated: result.deactivated,
  });
  return result;
}

async function updatePickupPoints(
  tx: Database,
  signal: AbortSignal,
  toUpsert: NonNullable<ReturnType<typeof mapToInsert>>[],
  freshIds: string[],
): Promise<OzonPvzSyncResult> {
  // Upsert батчами по 500 (Neon имеет ограничения параметров)
  const BATCH = 500;
  let upserted = 0;
  for (let i = 0; i < toUpsert.length; i += BATCH) {
    signal.throwIfAborted();
    const batch = toUpsert.slice(i, i + BATCH);
    await tx
      .insert(ozonPickupPoints)
      .values(batch)
      .onConflictDoUpdate({
        target: ozonPickupPoints.id,
        set: {
          name: sql`excluded.name`,
          address: sql`excluded.address`,
          city: sql`excluded.city`,
          lat: sql`excluded.lat`,
          lon: sql`excluded.lon`,
          workingHours: sql`excluded.working_hours`,
          meta: sql`excluded.meta`,
          isActive: sql`excluded.is_active`,
          syncedAt: sql`excluded.synced_at`,
        },
      });
    upserted += batch.length;
  }

  // Пометить закрытыми те ПВЗ, которых нет в свежем ответе Ozon
  signal.throwIfAborted();
  const deactivated = await tx
    .update(ozonPickupPoints)
    .set({ isActive: false })
    .where(
      and(
        eq(ozonPickupPoints.isActive, true),
        sql`${ozonPickupPoints.id} <> ALL(${sql.param(freshIds)}::text[])`,
      ),
    )
    .returning({ id: ozonPickupPoints.id });

  signal.throwIfAborted();
  return { configured: true, upserted, deactivated: deactivated.length };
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
