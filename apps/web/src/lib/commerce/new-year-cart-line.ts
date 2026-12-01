import type { CartItem } from "@/lib/cart/cart-context";
import { PHOTO_COLOR, PHOTO_SIZE } from "@/lib/made-to-order";
import {
  type NewYearConfiguratorProduct,
  newYearFigurinesPerItem,
  newYearProductImage,
  newYearSetContents,
  newYearSubcategoryFor,
} from "@/lib/new-year";

/**
 * Строка корзины сезонного изделия с мгновенной оплатой: без заявки мастеру,
 * состав набора сохраняется в заказ. Одна на конфигуратор и карточку товара.
 */
export function newYearCartLine(
  product: NewYearConfiguratorProduct,
): Omit<CartItem, "quantity"> {
  const subcategory = newYearSubcategoryFor(product);
  const figurines =
    subcategory === "ornaments"
      ? 1
      : subcategory === "ornament_sets"
        ? newYearFigurinesPerItem(product.slug)
        : 0;
  const contents =
    subcategory === "ornament_sets"
      ? newYearSetContents(product.slug)
      : undefined;
  return {
    productId: product.id,
    productSlug: product.slug,
    fulfillmentType: "made_to_order",
    instantMadeToOrder: true,
    options: {
      size: PHOTO_SIZE,
      color: PHOTO_COLOR,
      measurements: [],
      ...(contents?.length ? { contents } : {}),
    },
    name: product.name,
    image: newYearProductImage(product),
    price: Math.round(product.price * 100),
    ...(figurines > 0 ? { newYearFigurines: figurines } : {}),
    ...(subcategory ? { newYearSubcategory: subcategory } : {}),
  };
}
