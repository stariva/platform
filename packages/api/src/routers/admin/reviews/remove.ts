import { ORPCError } from "@orpc/server";
import { eq, reviewImportLockKey, reviews, sql } from "@stariva/db";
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
    // его на маркетплейсе снова. Один CTE-запрос атомарен на обоих драйверах
    // (neon-http не умеет интерактивные транзакции), а advisory lock встречает
    // такой же lock при импорте: гонка удаления и синхронизации не воскрешает отзыв.
    await context.db.execute(sql`
      with locked as (
        select
          pg_advisory_xact_lock(hashtextextended(${reviewImportLockKey(review.source, review.id)}, 0)) as acquired,
          cast(${review.source} as review_source) as source,
          ${input.id} as external_id
      ),
      tombstone as (
        insert into review_import_exclusions (source, external_id)
        select source, external_id
        from locked
        where source <> 'site'::review_source
        on conflict do nothing
        returning external_id
      ),
      deleted as (
        delete from reviews
        where id = (select external_id from locked)
        returning id
      )
      select count(*)::int as deleted_count from deleted
    `);

    const revalidated = await revalidateStorefront(REVIEW_PAGES);
    return { id: review.id, revalidated };
  });
