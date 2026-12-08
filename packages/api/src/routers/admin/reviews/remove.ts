import { ORPCError } from "@orpc/server";
import { eq, reviewImportExclusions, reviews } from "@stariva/db";
import { z } from "zod";

import { adminProcedure } from "../../../orpc";
import { revalidateStorefront } from "../../../storefront";
import { REVIEW_PAGES } from "./pages";

/**
 * Удаляет отзыв насовсем. Связи с товарами уходят каскадом. Чтобы просто
 * убрать отзыв с сайта, достаточно снять «На сайте» — удаление нужно для
 * спама и ошибочных отзывов. Медиа в бакете остаются. Для маркетплейсов
 * остаётся tombstone, чтобы синхронизация не импортировала отзыв заново.
 *
 * Участница, чей отзыв о мастер-классе удалён, сможет оставить новый: уникален
 * только отзыв на пару «пользователь — курс», а он освобождается.
 */
export const remove = adminProcedure
  .input(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, input }) => {
    const [review] = await context.db
      .select({ id: reviews.id, source: reviews.source })
      .from(reviews)
      .where(eq(reviews.id, input.id));
    if (!review) {
      throw new ORPCError("NOT_FOUND", { message: "Отзыв не найден" });
    }

    // Внешний отзыв нельзя удалить «до следующей синхронизации»: она увидит
    // его на маркетплейсе снова. Tombstone и удаление атомарны — иначе при
    // сбое между запросами отзыв либо вернулся бы, либо завис без обновлений.
    await context.db.transaction(async (tx) => {
      if (review.source !== "site") {
        await tx
          .insert(reviewImportExclusions)
          .values({ source: review.source, externalId: review.id })
          .onConflictDoNothing();
      }
      await tx.delete(reviews).where(eq(reviews.id, input.id));
    });

    const revalidated = await revalidateStorefront(REVIEW_PAGES);
    return { id: review.id, revalidated };
  });
