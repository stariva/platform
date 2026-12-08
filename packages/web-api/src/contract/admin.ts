import { error, oc } from "@orpc/contract";
import { z } from "zod";
import { madeToOrderSweepResult } from "./made-to-order";

/**
 * Процедуры, которые вызывает админка (app.stariva.ru, @stariva/api).
 * Доступ — по общему REVALIDATE_SECRET в `Authorization: Bearer …`.
 */

/** На сайте не задан REVALIDATE_SECRET: админке тут делать нечего. */
export const AdminNotConfiguredError = error("ADMIN_NOT_CONFIGURED", {
  message: "admin_not_configured",
});

/** У витрины нет ключей Ozon Seller API. */
export const OzonNotConfiguredError = error("OZON_NOT_CONFIGURED", {
  message: "ozon_not_configured",
});

/**
 * Ozon Seller API не ответил или ответил ошибкой. Процедуры вызывают только
 * свои воркер и админка, поэтому в message отдаём первопричину — иначе oRPC
 * прячет её, и разбирательство каждый раз идёт в логи сайта.
 */
export const OzonRequestFailedError = error("OZON_REQUEST_FAILED", {
  message: "ozon_request_failed",
});

const base = oc.errors({
  [AdminNotConfiguredError.code]: AdminNotConfiguredError,
});

export const ozonStockPushResultSchema = z.object({
  /** Артикулы, остаток которых Ozon принял. */
  updated: z.array(z.string()),
  /** Товары с подтверждённым остатком и нужной видимостью на Ozon. */
  syncedSlugs: z.array(z.string()),
  /** Ошибки обновления остатка или скрытия с витрины. */
  failed: z.array(z.object({ offerId: z.string(), error: z.string() })),
  /** SKU, скрытые с витрин Ozon и Селект. */
  hidden: z.array(z.number().int().positive()),
  /** SKU, выставленные на витрину Ozon: товары, которые продаются и там. */
  shown: z.array(z.number().int().positive()),
});

export type OzonStockPushResult = z.infer<typeof ozonStockPushResultSchema>;

export const ozonStockPullResultSchema = z.object({
  /** false — у витрины нет ключей Seller API, сверки не было. */
  configured: z.boolean(),
  /** Сколько товаров продаётся и на Ozon. */
  checked: z.number().int().nonnegative(),
  /** Товары, остаток которых уменьшен до свободного остатка на Ozon. */
  lowered: z.array(
    z.object({
      slug: z.string(),
      category: z.string(),
      from: z.number().int().nonnegative(),
      to: z.number().int().nonnegative(),
    }),
  ),
});

export type OzonStockPullResult = z.infer<typeof ozonStockPullResultSchema>;

export const ozonReviewSyncResultSchema = z.object({
  /** Сколько отзывов прочитано из списка Ozon. */
  scanned: z.number().int().nonnegative(),
  /** Новые отзывы, добавленные скрытыми на модерацию. */
  created: z.number().int().nonnegative(),
  /** Ранее импортированные отзывы, у которых обновились текст, оценка или медиа. */
  updated: z.number().int().nonnegative(),
  /** Актуальные или удалённые в админке отзывы, которые не потребовали записи. */
  skipped: z.number().int().nonnegative(),
  /** Новые отзывы без товара с таким SKU в каталоге — их привязывают вручную. */
  unlinked: z.number().int().nonnegative(),
  /** Отзывы, чьи подробности Ozon не отдал или которых не удалось записать в этом прогоне. */
  failed: z.number().int().nonnegative(),
  /** true — часть отзывов уже сохранена, но запись оставшейся части оборвалась ошибкой БД. */
  partial: z.boolean(),
});

export type OzonReviewSyncResult = z.infer<typeof ozonReviewSyncResultSchema>;

/**
 * Посылка изделия под заказ, которую упаковал мастер. Верхние границы — лимиты
 * Ozon Доставки для бизнеса: до 125 кг и до 250 см.
 */
export const madeToOrderParcelSchema = z.object({
  weightGrams: z.number().int().positive().max(125_000),
  lengthCm: z.number().int().positive().max(250),
  widthCm: z.number().int().positive().max(250),
  heightCm: z.number().int().positive().max(250),
});

export type MadeToOrderParcel = z.infer<typeof madeToOrderParcelSchema>;

export const ozonContract = {
  /**
   * Дублирует остаток товаров на FBS-склад Ozon и скрывает готовые изделия
   * с витрины Ozon; товары, которые продаются и на Ozon, наоборот, выставляет
   * на витрину. Админка зовёт после правки остатка или флага продажи на
   * Ozon: ключи Seller API есть только у витрины.
   */
  pushStock: base
    .errors({
      [OzonNotConfiguredError.code]: OzonNotConfiguredError,
      [OzonRequestFailedError.code]: OzonRequestFailedError,
    })
    .input(
      z.object({
        slugs: z.array(z.string().min(1).max(256)).min(1).max(100),
        /**
         * Только видимость на витрине Ozon, остаток не трогаем. Для
         * переключения продажи на Ozon: остаток пары товар-склад Ozon
         * принимает не чаще раза в 30 секунд и иначе отклоняет запрос.
         */
        visibilityOnly: z.boolean().optional(),
      }),
    )
    .output(ozonStockPushResultSchema),

  /**
   * Синхронизирует отзывы маркетплейса Ozon в reviews. Новые отзывы
   * добавляются скрытыми; уже импортированные обновляются без смены публикации,
   * подписи автора и ручной привязки к товарам. Ключи Seller API есть только
   * у витрины, поэтому админка вызывает синхронизацию через эту процедуру.
   */
  syncReviews: base
    .errors({
      [OzonNotConfiguredError.code]: OzonNotConfiguredError,
      [OzonRequestFailedError.code]: OzonRequestFailedError,
    })
    .output(ozonReviewSyncResultSchema),
};

export const adminContract = {
  ozon: ozonContract,
  madeToOrder: {
    /**
     * Кнопка «Создать отправления Ozon» в админке: полный прогон догонялки —
     * замена цен-заглушек до оплаты и создание зависших отправлений, если
     * вебхук не смог. Мастер зовёт её после починки ключей Ozon; крон
     * воркера при этом щупает только пульс интеграции, заказами управляет
     * мастер. Прогон идемпотентен, повтор безвреден.
     */
    sweep: base.output(madeToOrderSweepResult),
  },
  notifyBoostyOrder: base
    .input(z.object({ orderId: z.string().uuid() }))
    .output(z.object({ sent: z.boolean() })),

  /**
   * Выписывает чек НПД по оплаченному Boosty-заказу: вебхука от Boosty нет,
   * админка зовёт это после ручной сверки оплаты. true — заказ оплачен и чек
   * выписан (или алерт о сбое ушёл мастеру: тогда чек привязывают ссылкой).
   */
  issueBoostyReceipt: base
    .input(z.object({ orderId: z.string().uuid() }))
    .output(z.object({ issued: z.boolean() })),

  /**
   * Сбрасывает кэш страниц витрины после правок каталога. Путь с `[…]`
   * (шаблон маршрута) сбрасывает все его страницы.
   */
  revalidate: base
    .input(
      z.object({
        paths: z
          .array(
            z
              .string()
              .max(1024)
              .regex(/^\/[^\s?#]*$/, "Ожидается путь страницы"),
          )
          .min(1)
          .max(50),
      }),
    )
    .output(z.object({ revalidated: z.number().int().nonnegative() })),
};
