import {
  isNewYearGiftBoxSlug,
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  type NewYearSubcategory,
  newYearFigurinesPerItem,
} from "@/lib/new-year";

interface NewYearOfferItem {
  productSlug: string;
  quantity: number;
  /** В копейках, за единицу */
  price: number;
  /** Сколько фигурок в одной единице товара, если корзина это сохранила. */
  newYearFigurines?: number;
  /** Подкатегория из каталога или из сохранённой корзины. */
  newYearSubcategory?: NewYearSubcategory;
}

/**
 * Автоматическая акция «второй подарок»: за каждые два набора следующая
 * подарочная коробка идёт за полцены. Первая коробка всегда
 * полноценная — скидка именно на коробку второго набора. Если коробок несколько,
 * со скидкой идут самые дешёвые: так правило не зависит от порядка в корзине.
 *
 * Считается только итоговая скидка заказа, без изменения цены позиций: в чеке
 * ЮKassa она распределяется общей механикой amountDiscount, поэтому одинаково
 * работает и для коробок, объединённых в одну позицию с количеством 2+.
 */
export function newYearSecondBoxDiscountKopecks(
  items: readonly NewYearOfferItem[],
): number {
  let setUnits = 0;
  let boxUnits = 0;
  const boxPrices: number[] = [];

  for (const item of items) {
    if (item.quantity <= 0) continue;
    const isGiftBox = item.newYearSubcategory
      ? item.newYearSubcategory === "gift_boxes"
      : isNewYearGiftBoxSlug(item.productSlug);
    if (isGiftBox) {
      boxUnits += item.quantity;
      for (let index = 0; index < item.quantity; index += 1) {
        boxPrices.push(item.price);
      }
      continue;
    }

    const figurines =
      item.newYearFigurines ?? newYearFigurinesPerItem(item.productSlug);
    const isSet = item.newYearSubcategory
      ? item.newYearSubcategory === "ornament_sets"
      : figurines >= MIN_NEW_YEAR_ORNAMENT_QUANTITY;
    if (isSet) setUnits += item.quantity;
  }

  const discountableBoxes = Math.min(
    Math.floor(setUnits / 2),
    Math.max(boxUnits - 1, 0),
  );
  if (discountableBoxes === 0) return 0;

  boxPrices.sort((a, b) => a - b);
  return boxPrices
    .slice(0, discountableBoxes)
    .reduce((sum, price) => sum + Math.floor(price / 2), 0);
}
