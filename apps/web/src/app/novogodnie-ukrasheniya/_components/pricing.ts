import {
  isNewYearProductPurchasable,
  type NewYearProductGroups,
} from "@/lib/new-year";
import { formatPrice } from "@/lib/products";

/** «от 648 ₽» — самый доступный готовый набор коллекции. */
export function minSetPriceLabel(
  groups: NewYearProductGroups,
): string | undefined {
  const prices = groups.sets
    .filter(isNewYearProductPurchasable)
    .map((product) => product.price);
  if (prices.length === 0) return undefined;
  return `от ${formatPrice(Math.min(...prices))}`;
}

/** «по 108 ₽» при единой цене фигурок, «от 108 ₽» — при разной. */
export function ornamentPriceLabel(
  groups: NewYearProductGroups,
): string | undefined {
  const prices = groups.ornaments
    .filter(isNewYearProductPurchasable)
    .map((product) => product.price);
  if (prices.length === 0) return undefined;
  const min = Math.min(...prices);
  const uniform = prices.every((price) => price === min);
  return `${uniform ? "по" : "от"} ${formatPrice(min)}`;
}
