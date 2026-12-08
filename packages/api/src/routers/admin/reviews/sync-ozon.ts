import { z } from "zod";

import { adminProcedure } from "../../../orpc";
import {
  revalidateStorefront,
  syncStorefrontOzonReviews,
} from "../../../storefront";
import { REVIEW_PAGES } from "./pages";

const syncResultSchema = z.object({
  /** false — витрина недоступна, не настроена или Ozon отклонил запрос. */
  ran: z.boolean(),
  /** Причина неудачного запуска; null при успешном прогоне. */
  error: z.enum(["not_configured", "request_failed", "unreachable"]).nullable(),
  /** Первопричина отказа Ozon или соединения для сообщения администратору. */
  errorMessage: z.string().nullable(),
  scanned: z.number().int().nonnegative(),
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  unlinked: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  /** true — часть отзывов сохранена, но запись оставшейся части оборвалась ошибкой БД. */
  partial: z.boolean(),
  /** true — кэш страниц витрины уже сброшен. */
  revalidated: z.boolean(),
});

/**
 * Кнопка «Синхронизировать с Ozon» на странице отзывов. Чтение идёт через
 * витрину, потому что ключи Seller API хранятся у неё; новые отзывы всегда
 * приходят скрытыми и ждут проверки в таблице. Прогон идемпотентен: повтор
 * не создаёт дублей, а удалённые в админке отзывы пропускает по tombstone.
 */
export const syncOzon = adminProcedure
  .output(syncResultSchema)
  .handler(async () => {
    const response = await syncStorefrontOzonReviews();
    if (!response.result) {
      return {
        ran: false,
        error: response.error,
        errorMessage: response.errorMessage,
        scanned: 0,
        created: 0,
        updated: 0,
        skipped: 0,
        unlinked: 0,
        failed: 0,
        partial: false,
        revalidated: false,
      };
    }

    const result = response.result;
    const changed = result.created > 0 || result.updated > 0;
    // Даже частично записанные отзывы должны попасть в кэш витрины сразу;
    // failed/partial при этом остаются видны администратору в счётчиках.
    const revalidated = changed
      ? await revalidateStorefront(REVIEW_PAGES)
      : false;
    return {
      ran: true,
      error: null,
      errorMessage: null,
      ...result,
      revalidated,
    };
  });
