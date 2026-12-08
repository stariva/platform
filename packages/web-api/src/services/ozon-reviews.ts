import { logger } from "@stariva/config";
import { and, db, eq, inArray, sql } from "@stariva/db";
import { createDatabase } from "@stariva/db/client";
import {
  products,
  type ReviewVideo,
  reviewImportExclusions,
  reviewImportLockKey,
  reviewProducts,
  reviews,
} from "@stariva/db/schema";
import { z } from "zod";
import type { OzonReviewSyncResult } from "../contract";
import { mediaFromOzonReview } from "./ozon-review-media";
import { ozonSellerFetch } from "./ozon-stock";

const PAGE_SIZE = 100;
// Защита от бесконечного курсора: 5000 отзывов для магазина — уже аномалия
const MAX_PAGES = 50;
const DETAILS_CONCURRENCY = 4;
const syncDb = createDatabase("node");

const reviewSummarySchema = z.object({
  id: z.string().min(1),
  sku: z.coerce.number().int().positive(),
  text: z.string().default(""),
  rating: z.coerce.number().int().min(1).max(5),
  published_at: z.string().min(1),
  photos_amount: z.coerce.number().int().nonnegative().default(0),
  videos_amount: z.coerce.number().int().nonnegative().default(0),
});

const reviewListResponseSchema = z.object({
  reviews: z.array(reviewSummarySchema),
  has_next: z.boolean(),
  last_id: z.string().optional(),
});

const reviewPhotoSchema = z.object({
  url: z.string().min(1),
  width: z.coerce.number().int().positive().optional(),
  height: z.coerce.number().int().positive().optional(),
});

const reviewVideoSchema = z.object({
  url: z.string().min(1),
  preview_url: z.string().optional(),
  short_video_preview_url: z.string().optional(),
  width: z.coerce.number().int().positive().optional(),
  height: z.coerce.number().int().positive().optional(),
});

const reviewInfoResponseSchema = z.object({
  id: z.string().min(1),
  sku: z.coerce.number().int().positive(),
  text: z.string().default(""),
  rating: z.coerce.number().int().min(1).max(5),
  published_at: z.string().min(1),
  photos: z.array(reviewPhotoSchema).default([]),
  videos: z.array(reviewVideoSchema).default([]),
});

export type OzonReviewSummary = z.infer<typeof reviewSummarySchema>;
export type OzonReviewInfo = z.infer<typeof reviewInfoResponseSchema>;
export type OzonReviewListPage = z.infer<typeof reviewListResponseSchema>;

export interface OzonReviewGateway {
  list: (lastId?: string) => Promise<OzonReviewListPage>;
  info: (reviewId: string) => Promise<OzonReviewInfo>;
}

/** Seller API по тем же ключам, что и остатки: /v2/review/list + /v2/review/info. */
export function createOzonReviewGateway(): OzonReviewGateway {
  return {
    list: (lastId) =>
      ozonSellerFetch(
        "/v2/review/list",
        {
          limit: PAGE_SIZE,
          sort_dir: "DESC",
          // Без фильтров v2 отвечает только необработанные отзывы: для полного
          // импорта явно просим все статусы отзыва и заказа
          filters: { status: "ALL", order_status: "ALL" },
          ...(lastId ? { last_id: lastId } : {}),
        },
        reviewListResponseSchema,
      ),
    info: (reviewId) =>
      ozonSellerFetch(
        "/v2/review/info",
        { review_id: reviewId },
        reviewInfoResponseSchema,
      ),
  };
}

async function listAllReviews(
  gateway: OzonReviewGateway,
): Promise<OzonReviewSummary[]> {
  const summaries: OzonReviewSummary[] = [];
  let lastId: string | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await gateway.list(lastId);
    summaries.push(...data.reviews);
    const nextLastId = data.last_id;
    if (!data.has_next || !nextLastId || nextLastId === lastId) {
      return summaries;
    }
    lastId = nextLastId;
  }
  logger.warn("ozon.reviews.sync_page_limit", { pages: MAX_PAGES });
  return summaries;
}

function sameVideos(a: ReviewVideo[], b: ReviewVideo[]): boolean {
  return (
    a.length === b.length &&
    a.every((video, index) => {
      const other = b[index];
      return (
        other &&
        video.url === other.url &&
        video.previewUrl === other.previewUrl &&
        video.shortPreviewUrl === other.shortPreviewUrl &&
        video.width === other.width &&
        video.height === other.height
      );
    })
  );
}

function samePhotos(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((photo, index) => photo === b[index]);
}

async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await fn(items[index] as T);
      }
    }),
  );
  return results;
}

function reviewDate(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Забирает отзывы маркетплейса Ozon в таблицу reviews.
 *
 * Новые отзывы всегда появляются скрытыми: подпись Seller API не отдаёт,
 * поэтому перед публикацией администратор проверяет текст, медиа и подпись.
 * Уже импортированные отзывы синхронизация обновляет по тексту, оценке,
 * дате и числу медиа, но не трогает публикацию, подпись и ручную привязку
 * к товарам. Удалённые в админке внешние отзывы пропускает по tombstone.
 */
export async function syncOzonReviews(
  options: { gateway?: OzonReviewGateway } = {},
): Promise<OzonReviewSyncResult> {
  const gateway = options.gateway ?? createOzonReviewGateway();
  const summaries = await listAllReviews(gateway);
  const result: OzonReviewSyncResult = {
    scanned: summaries.length,
    created: 0,
    updated: 0,
    skipped: 0,
    unlinked: 0,
    failed: 0,
    partial: false,
  };
  if (summaries.length === 0) return result;

  const ids = summaries.map((summary) => summary.id);
  const skus = [...new Set(summaries.map((summary) => summary.sku))];
  const [existingRows, exclusions, productRows] = await Promise.all([
    db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        text: reviews.text,
        photos: reviews.photos,
        videos: reviews.videos,
        reviewedAt: reviews.reviewedAt,
      })
      .from(reviews)
      .where(and(eq(reviews.source, "ozon"), inArray(reviews.id, ids))),
    db
      .select({ externalId: reviewImportExclusions.externalId })
      .from(reviewImportExclusions)
      .where(
        and(
          eq(reviewImportExclusions.source, "ozon"),
          inArray(reviewImportExclusions.externalId, ids),
        ),
      ),
    db
      .select({
        id: products.id,
        name: products.name,
        ozonOfferId: products.ozonOfferId,
        ozonSku: products.ozonSku,
      })
      .from(products)
      .where(inArray(products.ozonSku, skus)),
  ]);

  const existingById = new Map(existingRows.map((row) => [row.id, row]));
  const excluded = new Set(exclusions.map((row) => row.externalId));
  const productBySku = new Map(
    productRows.flatMap((row) =>
      row.ozonSku === null ? [] : [[row.ozonSku, row] as const],
    ),
  );

  const work: {
    summary: OzonReviewSummary;
    existing?: (typeof existingRows)[number];
  }[] = [];
  for (const summary of summaries) {
    if (excluded.has(summary.id)) {
      result.skipped++;
      continue;
    }
    const existing = existingById.get(summary.id);
    if (existing) {
      const publishedAt = reviewDate(summary.published_at);
      const contentChanged =
        existing.rating !== summary.rating ||
        existing.text !== summary.text ||
        (publishedAt !== null &&
          existing.reviewedAt.getTime() !== publishedAt.getTime());
      const mediaCountChanged =
        existing.photos.length !== summary.photos_amount ||
        existing.videos.length !== summary.videos_amount;
      if (!contentChanged && !mediaCountChanged) {
        result.skipped++;
        continue;
      }
    }
    work.push({ summary, ...(existing && { existing }) });
  }

  const details = await mapConcurrent(
    work,
    DETAILS_CONCURRENCY,
    async ({ summary }) => {
      try {
        return await gateway.info(summary.id);
      } catch (error) {
        logger.warn("ozon.reviews.info_failed", {
          reviewId: summary.id,
          error: String(error),
        });
        return null;
      }
    },
  );

  let writeFailed = false;
  const markWriteFailure = (reviewId: string, error: unknown) => {
    if (!writeFailed) {
      logger.error("ozon.reviews.write_failed", error, { reviewId });
    }
    writeFailed = true;
    result.partial = true;
    result.failed++;
  };

  for (const [index, { summary, existing }] of work.entries()) {
    const info = details[index];
    if (!info) {
      result.failed++;
      continue;
    }
    const publishedAt = reviewDate(info.published_at || summary.published_at);
    if (!publishedAt) {
      logger.warn("ozon.reviews.invalid_date", { reviewId: summary.id });
      result.failed++;
      continue;
    }

    const media = mediaFromOzonReview(info);
    const product = productBySku.get(summary.sku);
    const text = info.text || summary.text;

    if (existing) {
      // Уже перенесённые в наш CDN фотографии не заменяем обратно ссылками
      // Ozon: фотографии отзыва не редактируются, поэтому при том же числе
      // сохраняем стабильные копии. Если число изменилось — берём актуальный набор.
      const photos =
        existing.photos.length === media.photos.length
          ? existing.photos
          : media.photos;
      const unchanged =
        existing.rating === info.rating &&
        existing.text === text &&
        existing.reviewedAt.getTime() === publishedAt.getTime() &&
        samePhotos(existing.photos, photos) &&
        sameVideos(existing.videos, media.videos);
      if (unchanged) {
        result.skipped++;
        continue;
      }
      if (writeFailed) {
        result.failed++;
        continue;
      }

      try {
        const [updatedRow] = await db
          .update(reviews)
          .set({
            rating: info.rating,
            text,
            reviewedAt: publishedAt,
            photos,
            videos: media.videos,
            ...(product && {
              productOfferId: product.ozonOfferId,
              productTitle: product.name,
            }),
          })
          .where(eq(reviews.id, existing.id))
          .returning({ id: reviews.id });
        // Параллельное удаление победило: отзыв не восстанавливаем и не считаем обновлением
        if (updatedRow) result.updated++;
        else result.skipped++;
      } catch (error) {
        markWriteFailure(summary.id, error);
      }
      continue;
    }

    if (writeFailed) {
      result.failed++;
      continue;
    }
    try {
      const inserted = await syncDb.transaction(async (tx) => {
        // Тот же advisory lock берёт удаление в админке. Если удаление успело
        // записать tombstone после первоначального чтения, увидим его здесь до insert.
        await tx.execute(sql`
          select pg_advisory_xact_lock(hashtextextended(${reviewImportLockKey("ozon", summary.id)}, 0))
        `);
        const [excludedRow] = await tx
          .select({ externalId: reviewImportExclusions.externalId })
          .from(reviewImportExclusions)
          .where(
            and(
              eq(reviewImportExclusions.source, "ozon"),
              eq(reviewImportExclusions.externalId, summary.id),
            ),
          )
          .limit(1);
        if (excludedRow) return null;

        const [row] = await tx
          .insert(reviews)
          .values({
            id: summary.id,
            source: "ozon",
            rating: info.rating,
            text,
            // Seller API не отдаёт имя автора отзыва: перед публикацией его проверяют
            reviewerName: "Покупатель Ozon",
            productOfferId: product?.ozonOfferId ?? null,
            productTitle: product?.name ?? null,
            photos: media.photos,
            videos: media.videos,
            reviewedAt: publishedAt,
            published: false,
          })
          .onConflictDoNothing()
          .returning({ id: reviews.id });
        if (row && product) {
          await tx
            .insert(reviewProducts)
            .values({ reviewId: summary.id, productId: product.id })
            .onConflictDoNothing();
        }
        return row;
      });
      if (!inserted) {
        result.skipped++;
        continue;
      }
      if (!product) result.unlinked++;
      result.created++;
    } catch (error) {
      markWriteFailure(summary.id, error);
    }
  }

  logger.info("ozon.reviews.synced", result);
  return result;
}
