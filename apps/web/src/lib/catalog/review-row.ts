import type { ReviewRow } from "@stariva/db/schema";
import type { Review } from "@/lib/catalog/types";

/** Строка reviews → отзыв витрины. Скрытые медиа на сайт не попадают. */
export function reviewRowToReview(
  row: ReviewRow,
  productIds: string[] = [],
): Review {
  return {
    id: row.id,
    rating: row.rating,
    text: row.text,
    date: row.reviewedAt.toISOString(),
    reviewerName: row.reviewerName,
    productOfferId: row.productOfferId ?? undefined,
    productTitle: row.productTitle ?? undefined,
    productIds,
    photos: row.showPhotos ? row.photos : [],
    videos: row.showPhotos ? row.videos : [],
    source: row.source,
    ...(row.workshopSlug ? { workshopSlug: row.workshopSlug } : {}),
  };
}
