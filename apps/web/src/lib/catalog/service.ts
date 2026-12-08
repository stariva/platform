import { logger } from "@stariva/config";
import { withDbRetry } from "@stariva/db";
import { cache } from "react";
import { z } from "zod";
import { isPurchasable } from "@/lib/in-stock";
import { categories, sectionRank } from "@/lib/products";
import { fetchPublishedProducts } from "./products-db";
import { fetchPublishedReviews } from "./reviews-db";
import type { Product, Review } from "./types";

export interface ProductsResult {
  products: Product[];
  status: "available" | "unavailable";
}

/**
 * База не ответила даже после ретраев. В рантайме выбрасывается из
 * getProductsResult: страницы каталога кэшируются ISR, и рендер с ошибкой —
 * единственный способ не записать деградированную версию в кэш. Next.js при
 * ошибке ревалидации продолжает раздавать последнюю успешно сгенерированную
 * страницу, поэтому кратковременный сбой базы вообще не виден посетителям.
 */
export class CatalogUnavailableError extends Error {
  constructor(cause: unknown) {
    super("catalog_unavailable", { cause });
    this.name = "CatalogUnavailableError";
  }
}

/**
 * Каталог и остатки — из своей базы (таблица products). Ozon нужен только для
 * доставки готовых изделий. Один запрос на рендер: страница, метаданные и
 * отзывы берут товары из одного результата.
 *
 * Транзиентные сбои TCP до Postgres (обрыв conntrack-записи в k3s, перезапуск
 * пода базы) ретраятся: одиночный сетевой сбой не должен уронить рендер.
 */
export const getProductsResult = cache(async (): Promise<ProductsResult> => {
  try {
    const products = await withDbRetry(fetchPublishedProducts);
    return { products, status: "available" };
  } catch (error) {
    logger.warn("catalog.products.unavailable", { error: String(error) });
    // Compile-only CI не поднимает Postgres и не публикует результат сборки;
    // только там разрешён явный обход через CATALOG_ALLOW_BUILD_WITHOUT_DB.
    // Deploy workflow такой обход не ставит: release image обязан собраться с
    // боевой базой или упасть, но не запечатать деградированный каталог в ISR.
    if (
      process.env.NEXT_PHASE === "phase-production-build" &&
      process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB === "true"
    ) {
      return { products: [], status: "unavailable" };
    }
    // В рантайме бросаем: ISR продолжит раздавать последний успешный вариант,
    // а деградированный рендер не попадёт в кэш.
    throw new CatalogUnavailableError(error);
  }
});

export async function getProducts(): Promise<Product[]> {
  return (await getProductsResult()).products;
}

export async function getProductsByCategory(
  category: string,
): Promise<Product[]> {
  const products = await getProducts();
  return products.filter((p) => p.category === category);
}

export async function getProductsBySubcategory(
  subcategory: string,
): Promise<Product[]> {
  const products = await getProducts();
  return products.filter((p) => p.subcategory === subcategory);
}

export async function getProductBySlug(
  slug: string,
): Promise<Product | undefined> {
  const products = await getProducts();
  return products.find((p) => p.slug === slug);
}

const productSlugSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/**
 * Товар по устаревшему адресу. Slug — это название с Ozon плюс последние
 * четыре цифры Ozon ID, поэтому после переименования хвост остаётся прежним.
 * Возвращает товар, только если хвост совпал ровно у одного.
 */
export async function getProductByStaleSlug(
  slug: string,
): Promise<Product | undefined> {
  if (!productSlugSchema.safeParse(slug).success) return undefined;
  const suffix = slug.match(/-(\d{4})$/)?.[0];
  if (!suffix) return undefined;
  const matches = (await getProducts()).filter((p) => p.slug.endsWith(suffix));
  return matches.length === 1 ? matches[0] : undefined;
}

/** Готовые изделия, которые можно сразу купить на сайте. */
export async function getInStockProducts(): Promise<Product[]> {
  return (await getInStockProductsResult()).products;
}

export async function getInStockProductsResult(): Promise<ProductsResult> {
  const result = await getProductsResult();
  return { ...result, products: result.products.filter(isPurchasable) };
}

export async function getFeaturedProducts(): Promise<Product[]> {
  const products = await getProducts();
  // Разделы по порядку (одежда первой), внутри раздела — порядок из админки
  const featured = products
    .filter((p) => p.featured)
    .sort((a, b) => sectionRank(a) - sectionRank(b));
  if (featured.length > 0) return featured;

  const result: Product[] = [];
  for (const cat of categories) {
    const catProducts = products.filter((p) => p.category === cat.slug);
    if (catProducts[0]) result.push(catProducts[0]);
  }
  return result.slice(0, 3);
}

export interface ReviewFilter {
  /** Наш товар (products.id) — отзывы только на него */
  productId?: string;
}

/**
 * Отзывы, которые мы сами отметили для показа в админке. Без фильтра — лучшие
 * отзывы магазина: сначала с фото или видео и развёрнутым текстом. Один запрос
 * к базе на рендер, как и у каталога.
 */
const getPublishedReviews = cache(async (): Promise<Review[]> => {
  try {
    return await withDbRetry(fetchPublishedReviews);
  } catch (error) {
    // Нет базы — просто не показываем отзывы, страница от этого не падает
    logger.warn("catalog.reviews.unavailable", { error: String(error) });
    return [];
  }
});

export async function getReviews(filter: ReviewFilter = {}): Promise<Review[]> {
  const { productId } = filter;
  const all = await getPublishedReviews();

  const byDate = (a: Review, b: Review) => b.date.localeCompare(a.date);
  if (productId) {
    // Отзыв о мастер-классе на карточке изделия исказил бы его рейтинг
    return all
      .filter((r) => !r.workshopSlug && r.productIds.includes(productId))
      .sort(byDate);
  }

  const score = (r: Review) =>
    (r.rating === 5 ? 2 : 0) +
    (r.photos.length > 0 || (r.videos?.length ?? 0) > 0 ? 2 : 0) +
    (r.text.length >= 80 ? 1 : 0);
  // Отзывы о мастер-классах — на их страницах, а не среди отзывов об изделиях
  const ranked = all
    .filter((r) => !r.workshopSlug)
    .sort((a, b) => score(b) - score(a) || byDate(a, b));

  // Сначала по одному отзыву на вид товара, чтобы в блоке не было пяти поясов подряд
  const seenProducts = new Set<string>();
  const firstPerProduct: Review[] = [];
  const rest: Review[] = [];
  for (const r of ranked) {
    // По названию: у разных расцветок пояса разные артикулы, но один «Пояс»
    const key = r.productTitle ?? r.productOfferId ?? r.id;
    if (seenProducts.has(key)) {
      rest.push(r);
    } else {
      seenProducts.add(key);
      firstPerProduct.push(r);
    }
  }
  return [...firstPerProduct, ...rest];
}

/**
 * Опубликованные отзывы участниц о мастер-классе: сначала с фото работы,
 * внутри — новые сверху.
 */
export async function getWorkshopReviews(slug: string): Promise<Review[]> {
  const all = await getPublishedReviews();
  const hasMedia = (r: Review) =>
    r.photos.length > 0 || (r.videos?.length ?? 0) > 0 ? 1 : 0;
  return all
    .filter((r) => r.workshopSlug === slug)
    .sort((a, b) => hasMedia(b) - hasMedia(a) || b.date.localeCompare(a.date));
}

/** Все опубликованные отзывы магазина, новые сверху — для страницы /reviews. */
export async function getAllReviews({
  verifiedOnly = false,
}: {
  /**
   * Только отзывы после покупки: с маркетплейсов (Ozon, Авито) и от
   * участниц мастер-классов из кабинета
   */
  verifiedOnly?: boolean;
} = {}): Promise<Review[]> {
  const all = await getPublishedReviews();
  return all
    .filter((review) => !verifiedOnly || isVerifiedReview(review))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Отзыв оставлен после покупки: на маркетплейсе или участницей мастер-класса
 * в кабинете — туда пускают только купивших.
 */
export function isVerifiedReview(review: Review): boolean {
  return review.source !== "site" || Boolean(review.workshopSlug);
}

export interface RatingSummary {
  average: number;
  count: number;
  /** Откуда оценки — для подписи «на Ozon и Авито» */
  sources: Review["source"][];
}

/** Средняя оценка по списку отзывов; null, если отзывов нет. */
export function summarizeRatings(reviews: Review[]): RatingSummary | null {
  if (reviews.length === 0) return null;
  const sum = reviews.reduce((total, review) => total + review.rating, 0);
  const sources = new Set(reviews.map((review) => review.source));
  return {
    average: sum / reviews.length,
    count: reviews.length,
    sources: (["ozon", "avito", "site"] as const).filter((s) => sources.has(s)),
  };
}

/** Рейтинг по тем же отзывам, что показываются на сайте. */
export async function getRatingSummary(
  productId?: string,
): Promise<RatingSummary | null> {
  return summarizeRatings(await getReviews({ productId }));
}

export { categories } from "@/lib/products";
