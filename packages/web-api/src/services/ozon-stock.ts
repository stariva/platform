import { logger } from "@stariva/config";
import { and, db, eq, inArray, isNotNull, lt, withDbRetry } from "@stariva/db";
import { products } from "@stariva/db/schema";
import { z } from "zod";
import type { OzonStockPullResult, OzonStockPushResult } from "../contract";
import { env } from "../env";

const OZON_API_URL = "https://api-seller.ozon.ru";
// Ограничение Ozon: до 100 пар товар-склад и до 100 SKU видимости за запрос
const BATCH_SIZE = 100;

const stocksResponseSchema = z.object({
  result: z.array(
    z.object({
      offer_id: z.string().optional(),
      updated: z.boolean(),
      errors: z
        .array(z.object({ code: z.string(), message: z.string().optional() }))
        .optional(),
    }),
  ),
});
const visibilityResponseSchema = z.object({
  items_errors: z
    .array(z.object({ code: z.string(), sku: z.coerce.number() }))
    .optional(),
});

export function isOzonSellerConfigured(): boolean {
  return !!env.OZON_CLIENT_ID && !!env.OZON_API_KEY;
}

export async function ozonSellerFetch<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  const clientId = env.OZON_CLIENT_ID;
  const apiKey = env.OZON_API_KEY;
  if (!clientId || !apiKey) throw new Error("ozon_seller_not_configured");

  const res = await fetch(`${OZON_API_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Client-Id": clientId,
      "Api-Key": apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`ozon_seller_request_failed_${res.status}: ${detail}`);
  }
  return schema.parse(await res.json());
}

function chunks<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    result.push(items.slice(i, i + BATCH_SIZE));
  }
  return result;
}

function stockQuery(slugs?: string[]) {
  return db
    .select({
      slug: products.slug,
      ozonProductId: products.ozonProductId,
      ozonOfferId: products.ozonOfferId,
      ozonSku: products.ozonSku,
      stockAvailable: products.stockAvailable,
      sellOnOzon: products.sellOnOzon,
    })
    .from(products)
    .where(
      and(
        isNotNull(products.ozonOfferId),
        slugs ? inArray(products.slug, slugs) : undefined,
      ),
    );
}

/**
 * Дублирует остаток готовых изделий из нашей БД на FBS-склад Ozon и скрывает
 * такие товары с витрин Ozon. Ozon Доставка продаёт только то, что числится
 * в остатке на Ozon, а на маркетплейсе эти изделия продавать не нужно.
 *
 * Исключение — товары с `sellOnOzon`: их, наоборот, показываем на витрине
 * Ozon, с любым остатком.
 *
 * Скрытие одностороннее: когда остаток кончился, товар остаётся скрытым —
 * на маркетплейс готовые изделия возвращаются вручную в кабинете Ozon.
 *
 * Без `slugs` отправляет все товары с артикулом Ozon, включая нулевой остаток.
 *
 * `visibilityOnly` — меняем только видимость, остаток не отправляем: Ozon
 * принимает остаток пары товар-склад не чаще раза в 30 секунд, и
 * переключение продажи на Ozon сразу после правки остатка иначе отклоняется.
 */
export async function pushStockToOzon(
  slugs?: string[],
  options: { visibilityOnly?: boolean } = {},
): Promise<OzonStockPushResult> {
  const visibilityOnly = options.visibilityOnly === true;
  while (true) {
    const rows = await withDbRetry(() => stockQuery(slugs));
    const outcome = await pushStockSnapshotToOzon(rows, visibilityOnly).then(
      (result) => ({ result }),
      (error: unknown) => ({ error }),
    );
    // Проверяем именно отправленный снимок: параллельное сохранение могло
    // отправить новый остаток раньше нашего запроса. В таком случае повторяем.
    const latest = await withDbRetry(() => stockQuery(slugs));
    if (
      rows.length === latest.length &&
      rows.every((row) =>
        latest.some(
          (current) =>
            current.slug === row.slug &&
            current.stockAvailable === row.stockAvailable &&
            current.ozonOfferId === row.ozonOfferId &&
            current.ozonSku === row.ozonSku &&
            current.ozonProductId === row.ozonProductId &&
            current.sellOnOzon === row.sellOnOzon,
        ),
      )
    ) {
      if ("error" in outcome) throw outcome.error;
      return outcome.result;
    }
  }
}

async function pushStockSnapshotToOzon(
  rows: Awaited<ReturnType<typeof stockQuery>>,
  visibilityOnly: boolean,
): Promise<OzonStockPushResult> {
  const result: OzonStockPushResult = {
    updated: [],
    syncedSlugs: [],
    failed: [],
    hidden: [],
    shown: [],
  };
  if (rows.length === 0) return result;

  for (const batch of visibilityOnly ? [] : chunks(rows)) {
    const data = await ozonSellerFetch(
      "/v2/products/stocks",
      {
        stocks: batch.map((row) => ({
          offer_id: row.ozonOfferId,
          ...(row.ozonProductId !== null && { product_id: row.ozonProductId }),
          stock: row.stockAvailable,
          warehouse_id: env.OZON_FBS_WAREHOUSE_ID,
        })),
      },
      stocksResponseSchema,
    );
    for (const item of data.result) {
      const offerId = item.offer_id ?? "";
      if (item.updated) {
        result.updated.push(offerId);
      } else {
        const error =
          item.errors?.map((e) => e.message || e.code).join("; ") ||
          "not_updated";
        result.failed.push({ offerId, error });
      }
    }
  }

  // NONE — скрыт везде, OZON — виден на витрине Ozon (без Селекта)
  const placements = rows.flatMap((row) => {
    if (row.ozonSku === null) return [];
    if (row.sellOnOzon) return [{ sku: row.ozonSku, placement: "OZON" }];
    if (row.stockAvailable > 0)
      return [{ sku: row.ozonSku, placement: "NONE" }];
    return [];
  });
  for (const batch of chunks(placements)) {
    const data = await ozonSellerFetch(
      "/v1/product/visibility/set",
      { item_placement: batch },
      visibilityResponseSchema,
    );
    const failedSkus = new Set(data.items_errors?.map((e) => e.sku));
    for (const error of data.items_errors ?? []) {
      result.failed.push({
        offerId:
          rows.find((row) => row.ozonSku === error.sku)?.ozonOfferId ?? "",
        error: `visibility_${error.code} (SKU ${error.sku})`,
      });
      logger.warn("ozon.visibility.failed", {
        sku: error.sku,
        code: error.code,
      });
    }
    for (const { sku, placement } of batch) {
      if (failedSkus.has(sku)) continue;
      (placement === "OZON" ? result.shown : result.hidden).push(sku);
    }
  }

  result.syncedSlugs = rows
    .filter(
      (row) =>
        row.ozonOfferId !== null &&
        (visibilityOnly || result.updated.includes(row.ozonOfferId)) &&
        !result.failed.some((failure) => failure.offerId === row.ozonOfferId) &&
        (row.sellOnOzon
          ? row.ozonSku !== null && result.shown.includes(row.ozonSku)
          : row.stockAvailable === 0 ||
            (row.ozonSku !== null && result.hidden.includes(row.ozonSku))),
    )
    .map((row) => row.slug);

  if (result.failed.length > 0) {
    logger.warn("ozon.stock.push_failed", { failed: result.failed });
  }
  return result;
}

const warehouseStocksResponseSchema = z.object({
  products: z
    .array(
      z.object({
        sku: z.coerce.number(),
        warehouse_id: z.coerce.number(),
        free_stock: z.coerce.number().int(),
      }),
    )
    .default([]),
  cursor: z.string().optional(),
  has_next: z.boolean().optional(),
});

// Свежую правку остатка не трогаем: админка могла ещё не успеть отправить
// её в Ozon, а оплаченный на сайте заказ — зарезервировать товар на Ozon.
const RECENT_EDIT_MS = 5 * 60_000;

/**
 * Подтягивает на сайт остаток товаров, которые продаются и на маркетплейсе
 * Ozon (`sellOnOzon`): покупка на Ozon уменьшает остаток только на складе
 * Ozon, и без сверки сайт продал бы то, чего уже нет.
 *
 * Остаток только уменьшается, до свободного остатка на нашем FBS-складе.
 * Вверх он не идёт: пополнение ведётся в админке, а отменённый на Ozon заказ
 * мастер возвращает в остаток сам.
 */
export async function pullStockFromOzon(): Promise<OzonStockPullResult> {
  const rows = await withDbRetry(() =>
    db
      .select({
        id: products.id,
        slug: products.slug,
        category: products.category,
        ozonSku: products.ozonSku,
        stockAvailable: products.stockAvailable,
      })
      .from(products)
      .where(and(eq(products.sellOnOzon, true), isNotNull(products.ozonSku))),
  );
  const result: OzonStockPullResult = {
    configured: true,
    checked: rows.length,
    lowered: [],
  };

  const free = new Map<number, number>();
  for (const batch of chunks(rows)) {
    let cursor: string | undefined;
    do {
      const data = await ozonSellerFetch(
        "/v2/product/info/stocks-by-warehouse/fbs",
        {
          sku: batch.map((row) => String(row.ozonSku)),
          limit: 1000,
          ...(cursor && { cursor }),
        },
        warehouseStocksResponseSchema,
      );
      for (const item of data.products) {
        if (item.warehouse_id === env.OZON_FBS_WAREHOUSE_ID) {
          free.set(item.sku, Math.max(item.free_stock, 0));
        }
      }
      cursor = data.has_next && data.cursor ? data.cursor : undefined;
    } while (cursor);
  }

  const cutoff = new Date(Date.now() - RECENT_EDIT_MS);
  for (const row of rows) {
    // Нет строки склада в ответе — остаток неизвестен, не обнуляем наугад
    const ozonFree = free.get(row.ozonSku as number);
    if (ozonFree === undefined || ozonFree >= row.stockAvailable) continue;
    // При потере ответа UPDATE мог уже примениться, а повтор вернул бы 0 строк.
    const updated = await db
      .update(products)
      .set({ stockAvailable: ozonFree })
      .where(
        and(
          eq(products.id, row.id),
          eq(products.sellOnOzon, true),
          // Остаток успели поменять — следующий прогон сверит заново
          eq(products.stockAvailable, row.stockAvailable),
          lt(products.updatedAt, cutoff),
        ),
      )
      .returning({ id: products.id });
    if (updated.length === 0) continue;
    result.lowered.push({
      slug: row.slug,
      category: row.category,
      from: row.stockAvailable,
      to: ozonFree,
    });
  }
  if (result.lowered.length > 0) {
    logger.info("ozon.stock.pulled", { lowered: result.lowered });
  }
  return result;
}
