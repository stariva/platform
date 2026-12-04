import type { ProductRow } from "@stariva/db/schema";
import type { Product } from "@/lib/catalog/types";
import {
  NEW_YEAR_LEAD_TIME_DAYS,
  newYearProductImage,
  newYearSubcategoryFor,
} from "@/lib/new-year";
import { toShortDescription } from "@/lib/ozon/transformers";
import { sanitizeDescriptionHtml } from "./sanitize-html";

const PLACEHOLDER_IMAGE =
  "https://cdn.stariva.ru/site/images/catalog/placeholder.jpg";
const DEFAULT_MATERIAL = "100% хлопок";

/**
 * Новогодние украшения, наборы и коробки печатаются, а не плетутся из шнура,
 * поэтому хлопковый фолбэк для них — враньё. Их состав на витрине не выводим,
 * даже если поле материала заполнено в базе.
 */
const PRINTED_SUBCATEGORIES = new Set([
  "ornaments",
  "ornament_sets",
  "gift_boxes",
]);

/** Строка таблицы products → модель витрины. Цены в базе — в копейках. */
export function productRowToProduct(row: ProductRow): Product {
  const ozonSku = row.ozonSku ?? undefined;
  const seasonalSubcategory = newYearSubcategoryFor(row);
  // Сезонные строки в legacy-подкатегории planters показываем со сроком
  // коллекции даже до применения миграции 0097: их прежние значения в базе
  // остались от макраме-сроков и противоречили бы лендингу.
  const legacySeasonal =
    seasonalSubcategory !== undefined && row.subcategory === "planters";
  const seasonalImage = newYearProductImage({ images: [], slug: row.slug });
  const fallbackImage =
    seasonalImage === "/placeholder.jpg" ? PLACEHOLDER_IMAGE : seasonalImage;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    // Карточка вставляет описание как HTML — пропускаем только разметку текста
    description: sanitizeDescriptionHtml(
      row.description || `<p>${row.name}</p>`,
    ),
    shortDescription: toShortDescription(row.description, row.name),
    price: row.price / 100,
    oldPrice: row.oldPrice === null ? undefined : row.oldPrice / 100,
    currency: "RUB",
    images: row.images.length > 0 ? row.images : [fallbackImage],
    category: row.category,
    subcategory: row.subcategory,
    ozonId: row.ozonProductId ?? undefined,
    ozonOfferId: row.ozonOfferId ?? undefined,
    offerId: row.ozonOfferId ?? undefined,
    ozonSku,
    ozonUrl:
      ozonSku || row.ozonProductId
        ? `https://www.ozon.ru/product/${ozonSku ?? row.ozonProductId}`
        : undefined,
    // Готовое изделие можно отправить только Ozon Доставкой, то есть по SKU
    inStock: ozonSku !== undefined && row.stockAvailable > 0,
    stockAvailable: row.stockAvailable,
    madeToOrder: row.madeToOrder,
    leadTimeDays: legacySeasonal
      ? NEW_YEAR_LEAD_TIME_DAYS
      : row.leadTimeMinDays !== null && row.leadTimeMaxDays !== null
        ? { min: row.leadTimeMinDays, max: row.leadTimeMaxDays }
        : seasonalSubcategory
          ? NEW_YEAR_LEAD_TIME_DAYS
          : undefined,
    material: PRINTED_SUBCATEGORIES.has(row.subcategory)
      ? undefined
      : row.material || DEFAULT_MATERIAL,
    dimensions: row.dimensions ?? undefined,
    careInstructions: row.careInstructions ?? undefined,
    ideaAuthor: row.ideaAuthor ?? undefined,
    color: row.color ?? undefined,
    sizes: row.sizes.length > 0 ? row.sizes : undefined,
    bestFor: row.bestFor ?? undefined,
    highlights: row.highlights.length > 0 ? row.highlights : undefined,
    featured: row.featured,
    seoTitle: row.seoTitle ?? undefined,
    seoDescription: row.seoDescription ?? undefined,
  };
}
