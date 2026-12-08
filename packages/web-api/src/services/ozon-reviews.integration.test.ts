import { expect, test } from "bun:test";
import type { OzonReviewInfo, OzonReviewSummary } from "./ozon-reviews";

const DATE = "2026-11-20T12:00:00Z";

function summary(
  id: string,
  sku: number,
  text: string,
  media: { photos?: number; videos?: number } = {},
): OzonReviewSummary {
  return {
    id,
    sku,
    text,
    rating: 5,
    published_at: DATE,
    photos_amount: media.photos ?? 0,
    videos_amount: media.videos ?? 0,
  };
}

function info(
  id: string,
  sku: number,
  text: string,
  media: { photos?: string[]; videos?: string[] } = {},
): OzonReviewInfo {
  return {
    id,
    sku,
    text,
    rating: 5,
    published_at: DATE,
    photos: (media.photos ?? []).map((url) => ({
      url,
      width: 900,
      height: 1200,
    })),
    videos: (media.videos ?? []).map((url) => ({
      url,
      preview_url: `${url}.jpg`,
      short_video_preview_url: `${url}.short.mp4`,
      width: 720,
      height: 1280,
    })),
  };
}

// Мигрированная одноразовая база: `bun run test:integration` готовит её сам.
test.skipIf(!process.env.OZON_REVIEW_SYNC_TEST_DATABASE_URL)(
  "Ozon review sync imports media once, updates content and respects tombstones",
  async () => {
    process.env.POSTGRES_URL =
      process.env.OZON_REVIEW_SYNC_TEST_DATABASE_URL ?? "";

    const { db, eq, inArray } = await import("@stariva/db");
    const { products, reviewImportExclusions, reviewProducts, reviews } =
      await import("@stariva/db/schema");
    const { syncOzonReviews } = await import("./ozon-reviews");

    await db.insert(products).values({
      id: "sync-product",
      slug: "sync-product",
      name: "Абажур для синхронизации",
      category: "interior",
      subcategory: "lampshades",
      status: "published",
      price: 100_000,
      ozonOfferId: "SYNC-001",
      ozonSku: 987_654_321,
    });
    await db.insert(reviews).values({
      id: "existing-review",
      source: "ozon",
      rating: 4,
      text: "Старый текст",
      reviewerName: "Галина П.",
      photos: ["https://cdn.stariva.ru/reviews/existing-review/stable.jpg"],
      reviewedAt: new Date(DATE),
      published: true,
    });
    await db.insert(reviewImportExclusions).values({
      source: "ozon",
      externalId: "excluded-review",
    });

    const summaries = [
      summary("linked-review", 987_654_321, "Новый отзыв", {
        photos: 1,
        videos: 1,
      }),
      summary("unlinked-review", 111_111_111, "Без товара"),
      summary("existing-review", 987_654_321, "Новый текст", {
        photos: 1,
        videos: 1,
      }),
      summary("excluded-review", 987_654_321, "Удалён в админке"),
      summary("failing-review", 987_654_321, "Не отдался"),
    ];
    const details = new Map([
      [
        "linked-review",
        info("linked-review", 987_654_321, "Новый отзыв", {
          photos: ["https://cdn.example/photo.jpg"],
          videos: ["https://cdn.example/video.mp4"],
        }),
      ],
      ["unlinked-review", info("unlinked-review", 111_111_111, "Без товара")],
      [
        "existing-review",
        info("existing-review", 987_654_321, "Новый текст", {
          photos: ["https://cdn.example/new-photo.jpg"],
          videos: ["https://cdn.example/new-video.mp4"],
        }),
      ],
      [
        "excluded-review",
        info("excluded-review", 987_654_321, "Удалён в админке"),
      ],
    ]);
    const infoCalls: string[] = [];
    const gateway = {
      list: async () => ({ reviews: summaries, has_next: false }),
      info: async (reviewId: string) => {
        infoCalls.push(reviewId);
        if (reviewId === "failing-review") throw new Error("ozon is down");
        const detail = details.get(reviewId);
        if (!detail) throw new Error(`unexpected review ${reviewId}`);
        return detail;
      },
    };

    const first = await syncOzonReviews({ gateway });
    expect(first).toEqual({
      scanned: 5,
      created: 2,
      updated: 1,
      skipped: 1,
      unlinked: 1,
      failed: 1,
      partial: false,
    });
    expect(infoCalls).not.toContain("excluded-review");

    const rows = await db
      .select()
      .from(reviews)
      .where(
        inArray(reviews.id, [
          "linked-review",
          "unlinked-review",
          "existing-review",
          "excluded-review",
          "failing-review",
        ]),
      );
    const byId = new Map(rows.map((row) => [row.id, row]));

    expect(byId.get("linked-review")).toMatchObject({
      source: "ozon",
      rating: 5,
      text: "Новый отзыв",
      reviewerName: "Покупатель Ozon",
      productOfferId: "SYNC-001",
      productTitle: "Абажур для синхронизации",
      photos: ["https://cdn.example/photo.jpg"],
      published: false,
    });
    expect(byId.get("linked-review")?.videos).toEqual([
      {
        url: "https://cdn.example/video.mp4",
        previewUrl: "https://cdn.example/video.mp4.jpg",
        shortPreviewUrl: "https://cdn.example/video.mp4.short.mp4",
        width: 720,
        height: 1280,
      },
    ]);
    expect(
      await db
        .select()
        .from(reviewProducts)
        .where(eq(reviewProducts.reviewId, "linked-review")),
    ).toEqual([{ reviewId: "linked-review", productId: "sync-product" }]);

    expect(byId.get("unlinked-review")).toMatchObject({
      productOfferId: null,
      productTitle: null,
      published: false,
    });
    expect(byId.get("existing-review")).toMatchObject({
      text: "Новый текст",
      reviewerName: "Галина П.",
      published: true,
      photos: ["https://cdn.stariva.ru/reviews/existing-review/stable.jpg"],
    });
    expect(byId.get("existing-review")?.videos).toHaveLength(1);
    expect(byId.has("excluded-review")).toBe(false);
    expect(byId.has("failing-review")).toBe(false);

    infoCalls.length = 0;
    const second = await syncOzonReviews({ gateway });
    expect(second).toEqual({
      scanned: 5,
      created: 0,
      updated: 0,
      skipped: 4,
      unlinked: 0,
      failed: 1,
      partial: false,
    });
    expect(infoCalls).toEqual(["failing-review"]);
  },
);

// Если отзыв удалили, пока синхронизация догружала details, ни update, ни insert
// не должны вернуть его в очередь модерации.
test.skipIf(!process.env.OZON_REVIEW_SYNC_TEST_DATABASE_URL)(
  "Ozon review sync does not resurrect reviews deleted during the run",
  async () => {
    process.env.POSTGRES_URL =
      process.env.OZON_REVIEW_SYNC_TEST_DATABASE_URL ?? "";

    const { db, eq, inArray } = await import("@stariva/db");
    const { reviewImportExclusions, reviews } = await import(
      "@stariva/db/schema"
    );
    const { syncOzonReviews } = await import("./ozon-reviews");

    const existingId = "race-existing-review";
    const newId = "race-new-review";
    await db.insert(reviews).values({
      id: existingId,
      source: "ozon",
      rating: 5,
      text: "Старый текст",
      reviewerName: "Покупатель Ozon",
      reviewedAt: new Date(DATE),
      published: false,
    });

    const gateway = {
      list: async () => ({
        reviews: [
          summary(existingId, 111_111_111, "Новый текст"),
          summary(newId, 111_111_111, "Новый отзыв"),
        ],
        has_next: false,
      }),
      info: async (reviewId: string) => {
        if (reviewId === existingId) {
          await db
            .insert(reviewImportExclusions)
            .values({ source: "ozon", externalId: existingId })
            .onConflictDoNothing();
          await db.delete(reviews).where(eq(reviews.id, existingId));
          return info(existingId, 111_111_111, "Новый текст");
        }
        if (reviewId === newId) {
          await db
            .insert(reviewImportExclusions)
            .values({ source: "ozon", externalId: newId })
            .onConflictDoNothing();
          return info(newId, 111_111_111, "Новый отзыв");
        }
        throw new Error(`unexpected review ${reviewId}`);
      },
    };

    expect(await syncOzonReviews({ gateway })).toEqual({
      scanned: 2,
      created: 0,
      updated: 0,
      skipped: 2,
      unlinked: 0,
      failed: 0,
      partial: false,
    });

    const rows = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(inArray(reviews.id, [existingId, newId]));
    expect(rows).toEqual([]);
  },
);

// Ошибка записи не прячет уже сохранённые отзывы: результат возвращается
// с partial, а незаписанный хвост считается failed для повторного прогона.
test.skipIf(!process.env.OZON_REVIEW_SYNC_TEST_DATABASE_URL)(
  "Ozon review sync returns partial counters after a database write failure",
  async () => {
    process.env.POSTGRES_URL =
      process.env.OZON_REVIEW_SYNC_TEST_DATABASE_URL ?? "";

    const { db, inArray, sql } = await import("@stariva/db");
    const { reviews } = await import("@stariva/db/schema");
    const { syncOzonReviews } = await import("./ozon-reviews");

    await db.execute(sql`
      create or replace function reject_ozon_review_sync_test()
      returns trigger language plpgsql as $$
      begin
        if new.id = 'write-failure-review' then
          raise exception 'forced write failure';
        end if;
        return new;
      end;
      $$
    `);
    await db.execute(sql`
      drop trigger if exists reject_ozon_review_sync_test on reviews
    `);
    await db.execute(sql`
      create trigger reject_ozon_review_sync_test
      before insert on reviews
      for each row execute function reject_ozon_review_sync_test()
    `);

    const ids = [
      "write-success-review",
      "write-failure-review",
      "write-later-review",
    ];
    const gateway = {
      list: async () => ({
        reviews: ids.map((id) => summary(id, 111_111_111, `Отзыв ${id}`)),
        has_next: false,
      }),
      info: async (reviewId: string) =>
        info(reviewId, 111_111_111, `Отзыв ${reviewId}`),
    };

    expect(await syncOzonReviews({ gateway })).toEqual({
      scanned: 3,
      created: 1,
      updated: 0,
      skipped: 0,
      unlinked: 1,
      failed: 2,
      partial: true,
    });

    const rows = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(inArray(reviews.id, ids));
    expect(rows).toEqual([{ id: "write-success-review" }]);
  },
);
