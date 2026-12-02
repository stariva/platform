import { adventCurrentDay } from "@/lib/advent";
import {
  isYearObereg2027Slug,
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  type NewYearSubcategory,
  newYearFigurinesPerItem,
} from "@/lib/new-year";
import { newYearSecondBoxDiscountKopecks } from "./new-year-second-box-offer";

export const YEAR_OBEREG_SET_DISCOUNT_PERCENT = 25;
export const YEAR_OBEREG_DAY_DISCOUNT_PERCENT = 50;
export const YEAR_OBEREG_FREE_FIGURINE_THRESHOLD = 14;
export const YEAR_OBEREG_ADVENT_DAY = 6;

/** 6 декабря в адвенте открывается коза — в этот день оберег года выгоднее. */
export function isYearObereg2027Day(now = new Date()): boolean {
  return adventCurrentDay(now) === YEAR_OBEREG_ADVENT_DAY;
}

interface NewYearAutomaticOfferItem {
  productSlug: string;
  quantity: number;
  /** В копейках, за единицу */
  price: number;
  /** Сколько маленьких фигурок в одной единице товара, если корзина это сохранила. */
  newYearFigurines?: number;
  /** Подкатегория из каталога или сохранённой корзины — нужна акции второго футляра. */
  newYearSubcategory?: NewYearSubcategory;
}

/** Маленькие фигурки, которые дают право на выгоду для большого оберега года. Сам оберег не участвует. */
export function newYearQualifyingFigurines(
  items: readonly NewYearAutomaticOfferItem[],
): number {
  return items.reduce((sum, item) => {
    if (item.quantity <= 0 || isYearObereg2027Slug(item.productSlug)) {
      return sum;
    }
    return (
      sum +
      item.quantity *
        (item.newYearFigurines ?? newYearFigurinesPerItem(item.productSlug))
    );
  }, 0);
}

/**
 * Автоматическая акция для большого оберега «2027»:
 * — 7+ маленьких фигурок в заказе: первый оберег со скидкой 25%;
 * — 6 декабря, в день Козы: скидка на него вырастает до 50%;
 * — 14+ маленьких фигурок: первый оберег в подарок.
 *
 * Скидка считается от цены каталога на сервере и только для одной штуки:
 * дополнительные обереги для родных и коллег идут по обычной цене. Так акция
 * повышает средний чек, но не превращает крупную фигурку в массовую раздачу.
 */
export function newYearObereg2027DiscountKopecks(
  items: readonly NewYearAutomaticOfferItem[],
  now = new Date(),
): number {
  const qualifyingFigurines = newYearQualifyingFigurines(items);
  if (qualifyingFigurines < MIN_NEW_YEAR_ORNAMENT_QUANTITY) return 0;

  const oberegPrices = items.flatMap((item) =>
    isYearObereg2027Slug(item.productSlug) && item.quantity > 0
      ? [item.price]
      : [],
  );
  if (oberegPrices.length === 0) return 0;

  const unitPrice = Math.min(...oberegPrices);
  if (qualifyingFigurines >= YEAR_OBEREG_FREE_FIGURINE_THRESHOLD) {
    return unitPrice;
  }
  const percent = isYearObereg2027Day(now)
    ? YEAR_OBEREG_DAY_DISCOUNT_PERCENT
    : YEAR_OBEREG_SET_DISCOUNT_PERCENT;
  return Math.floor((unitPrice * percent) / 100);
}

export interface NewYearAutomaticDiscounts {
  secondBoxKopecks: number;
  obereg2027Kopecks: number;
  totalKopecks: number;
}

/** Все автоматические сезонные скидки заказа: и футляр второго подарка, и оберег года. */
export function newYearAutomaticDiscounts(
  items: readonly NewYearAutomaticOfferItem[],
  now = new Date(),
): NewYearAutomaticDiscounts {
  const secondBoxKopecks = newYearSecondBoxDiscountKopecks(items);
  const obereg2027Kopecks = newYearObereg2027DiscountKopecks(items, now);
  return {
    secondBoxKopecks,
    obereg2027Kopecks,
    totalKopecks: secondBoxKopecks + obereg2027Kopecks,
  };
}
