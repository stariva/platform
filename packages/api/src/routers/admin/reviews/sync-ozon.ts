import { z } from "zod";

import { adminProcedure } from "../../../orpc";
import {
  revalidateStorefront,
  syncStorefrontOzonReviews,
} from "../../../storefront";
import { REVIEW_PAGES } from "./pages";

const syncResultSchema = z.object({
  /** false — витрина недоступна: нет настроек, сбой связи или отказ Ozon. */
  ran: z.boolean(),
  scanned: z.number().int().nonnegative(),
  created: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  unlinked: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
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
    const result = await syncStorefrontOzonReviews();
    if (!result) {
      return {
        ran: false,
        scanned: 0,
        created: 0,
        updated: 0,
        skipped: 0,
        unlinked: 0,
        failed: 0,
        revalidated: false,
      };
    }

    const changed = result.created > 0 || result.updated > 0;
    const revalidated = changed
      ? await revalidateStorefront(REVIEW_PAGES)
      : false;
    return { ran: true, ...result, revalidated };
  });
