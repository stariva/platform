import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "../auth/user";
import { products } from "./products";

export const reviewSource = pgEnum("review_source", [
  "ozon", // перенесён с Ozon
  "avito", // перенесён с Авито
  "site", // оставлен напрямую на сайте
]);

export type ReviewSource = (typeof reviewSource.enumValues)[number];

/** Ключ advisory lock, которым удаление и повторный импорт сериализуют один внешний отзыв. */
export function reviewImportLockKey(
  source: ReviewSource,
  externalId: string,
): string {
  return `review-import:${source}:${externalId}`;
}

/** Видео из отзыва покупателя. URL — внешний CDN маркетплейса или наш публичный бакет. */
export interface ReviewVideo {
  url: string;
  /** Статичный кадр-превью для обложки плеера. */
  previewUrl?: string;
  /** Короткое зацикленное превью, если его отдал маркетплейс. */
  shortPreviewUrl?: string;
  width?: number;
  height?: number;
}

/**
 * Отзыв покупателя. Источник правды для сайта — эта таблица.
 *
 * Отзывы с маркетплейсов переносятся сюда как есть, но на сайте виден только
 * тот, что отмечен published: медиа и имя автора — его персональные данные,
 * поэтому каждый отзыв сначала проверяют в админке. Фото и видео можно скрыть
 * отдельно (showPhotos), не убирая сам отзыв.
 *
 * К каким товарам относится отзыв — в review_products: объявление на Авито —
 * это модель во всех цветах, а у нас отдельная карточка на каждый цвет.
 */
export const reviews = pgTable(
  "reviews",
  {
    // Для отзывов с Ozon — их uuid, с Авито — avito-…, чтобы повторный импорт
    // не плодил дубли
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    source: reviewSource("source").notNull().default("ozon"),
    rating: integer("rating").notNull(),
    text: text("text").notNull(),
    // Как автор подписан на витрине: имя и первая буква фамилии
    reviewerName: text("reviewer_name").notNull(),
    // Товар, как он назван в источнике: артикул Ozon и название карточки или
    // объявления. На витрину отзыв попадает по review_products, не по ним.
    productOfferId: text("product_offer_id"),
    productTitle: text("product_title"),
    // Ссылки на фото в нашем публичном бакете (пока не перенесены — на CDN Ozon)
    photos: text("photos").array().notNull().default(sql`'{}'::text[]`),
    // Видео из отзыва. У Ozon это ссылки на его CDN; показываются тем же
    // разрешением showPhotos, потому что это тоже персональные данные автора.
    videos: jsonb("videos")
      .$type<ReviewVideo[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull(),

    // Показывать ли отзыв на сайте. Новые отзывы скрыты, пока их не проверили.
    published: boolean("published").notNull().default(false),
    // Несмотря на имя колонки, переключатель относится ко всем медиа: фото и видео.
    showPhotos: boolean("show_photos").notNull().default(true),

    // Отзыв о мастер-классе, оставленный купившим в кабинете. Автор — всегда
    // покупатель этого мастер-класса: один отзыв на курс, его можно править.
    workshopSlug: text("workshop_slug"),
    userId: text("user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    // Когда автор согласился показать на сайте имя, текст и медиа (152-ФЗ)
    publishConsentAt: timestamp("publish_consent_at", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdateFn(() => new Date())
      .notNull(),
  },
  (table) => [
    index("reviews_listing_idx").on(table.published, table.reviewedAt),
    index("reviews_product_offer_id_idx").on(table.productOfferId),
    // NULL не совпадают: отзывы без автора (с маркетплейсов) не мешают друг другу
    uniqueIndex("reviews_user_workshop_uq").on(
      table.userId,
      table.workshopSlug,
    ),
    check("reviews_rating_range", sql`${table.rating} BETWEEN 1 AND 5`),
  ],
);

/**
 * Внешние отзывы, которые синхронизация больше не должна импортировать.
 * Сам отзыв удаляется из reviews, а здесь остаётся tombstone: иначе следующая
 * синхронизация Ozon вернула бы удалённый отзыв на модерацию.
 */
export const reviewImportExclusions = pgTable(
  "review_import_exclusions",
  {
    source: reviewSource("source").notNull(),
    externalId: text("external_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.externalId] })],
);

/**
 * Товары, на карточках которых показывается отзыв. Отзыв без связей — отзыв
 * о мастерской: виден только в общих блоках.
 */
export const reviewProducts = pgTable(
  "review_products",
  {
    reviewId: text("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.reviewId, table.productId] }),
    index("review_products_product_id_idx").on(table.productId),
  ],
);

export type ReviewRow = typeof reviews.$inferSelect;
export type NewReviewRow = typeof reviews.$inferInsert;
