import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import type { CartValidationLine } from "@/lib/cart/validation";
import { getProductsResult } from "@/lib/catalog/service";
import {
  isCatalogProductBuyable,
  isMadeToOrderBuyable,
  MAX_ITEM_QUANTITY,
  priceInKopecks,
} from "@/lib/commerce/catalog";
import { hasPurchasedElkaWorkshop } from "@/lib/commerce/elka-kit-offer";
import { elkaKitPrice } from "@/lib/commerce/elka-kit-price";
import { MAX_MADE_TO_ORDER_QUANTITY } from "@/lib/commerce/made-to-order-options";
import { isKit } from "@/lib/in-stock";
import { newYearSubcategoryFor } from "@/lib/new-year";

export const runtime = "nodejs";

const fulfillmentTypeSchema = z.enum(["stock", "made_to_order"]);

const bodySchema = z.object({
  kitAccessMode: z.enum(["single_lesson", "separate_gifts"]).optional(),
  lines: z
    .array(
      z.object({
        productSlug: z.string().min(1).max(256),
        fulfillmentType: fulfillmentTypeSchema,
      }),
    )
    .min(1)
    .max(100),
});

/**
 * Актуальные цена и остаток для товаров из корзины. Данные публичные (те же,
 * что в каталоге), поэтому без авторизации. Заказ всё равно пересчитывается на
 * сервере — это подсказка для корзины, а не гарантия.
 */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const { products, status } = await getProductsResult();
  if (status === "unavailable") {
    return NextResponse.json(
      { error: "Каталог временно недоступен" },
      { status: 503 },
    );
  }

  const session = parsed.data.kitAccessMode ? null : await getSession();
  const elkaKitOwner = session
    ? await hasPurchasedElkaWorkshop(session.user.id)
    : false;

  const productsBySlug = new Map(products.map((p) => [p.slug, p]));
  const requested = new Map(
    parsed.data.lines.map((line) => [
      `${line.fulfillmentType}:${line.productSlug}`,
      line,
    ]),
  );
  const lines: CartValidationLine[] = [...requested.values()].map(
    ({ productSlug, fulfillmentType }) => {
      const product = productsBySlug.get(productSlug);
      if (!product) {
        return {
          productSlug,
          fulfillmentType,
          available: false,
          reason: "missing",
        };
      }
      const price = priceInKopecks(product);

      if (fulfillmentType === "made_to_order") {
        // Изделие под заказ не зависит от остатка: нужна только цена и признак «плетём под заказ»
        if (!isMadeToOrderBuyable(product) || price === null) {
          return {
            productSlug,
            fulfillmentType,
            available: false,
            reason: "missing",
          };
        }
        const newYearSubcategory = newYearSubcategoryFor(product);
        return {
          productSlug,
          fulfillmentType,
          available: true,
          name: product.name,
          image: product.images[0] ?? "",
          price,
          maxQuantity: MAX_MADE_TO_ORDER_QUANTITY,
          ...(newYearSubcategory ? { newYearSubcategory } : {}),
          ...(product.leadTimeDays
            ? { leadTimeDays: product.leadTimeDays }
            : {}),
        };
      }

      if (!isCatalogProductBuyable(product) || price === null) {
        return {
          productSlug,
          fulfillmentType,
          available: false,
          reason: "sold_out",
        };
      }
      return {
        productSlug,
        fulfillmentType,
        available: true,
        name: product.name,
        image: product.images[0] ?? "",
        ozonSku: product.ozonSku as number,
        price: elkaKitPrice(productSlug, price, elkaKitOwner),
        maxQuantity: Math.min(MAX_ITEM_QUANTITY, product.stockAvailable),
        // Корзина, собранная до появления подарка, не помнит, что это набор
        ...(isKit(product) ? { kit: true } : {}),
      };
    },
  );

  return NextResponse.json(
    { lines },
    { headers: { "Cache-Control": "no-store" } },
  );
}
