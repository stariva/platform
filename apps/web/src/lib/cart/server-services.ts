import type {
  CartEventInput,
  CartValidateInput,
  CartValidationLine,
  CheckoutLeadInput,
} from "@stariva/web-api/contract";
import { attributionFromRequest } from "@/lib/campaign-attribution";
import { recordCartEvent } from "@/lib/cart/event-log";
import {
  CatalogUnavailableError,
  getProductsResult,
} from "@/lib/catalog/service";
import type { Product } from "@/lib/catalog/types";
import {
  isCatalogProductBuyable,
  isMadeToOrderBuyable,
  MAX_ITEM_QUANTITY,
  priceInKopecks,
} from "@/lib/commerce/catalog";
import { recordCheckoutLead } from "@/lib/commerce/checkout-lead-log";
import { hasPurchasedElkaWorkshop } from "@/lib/commerce/elka-kit-offer";
import { elkaKitPrice } from "@/lib/commerce/elka-kit-price";
import { MAX_MADE_TO_ORDER_QUANTITY } from "@/lib/commerce/made-to-order-options";
import { isKit } from "@/lib/in-stock";
import {
  isYearObereg2027Slug,
  MAX_YEAR_OBEREG_2027_QUANTITY,
  newYearSubcategoryFor,
} from "@/lib/new-year";
import { collectVisitor } from "@/lib/visitor";

/** Origin браузера должен совпадать с публичным хостом, как в legacy route handlers. */
function sameOriginHeaders(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (!origin) return true;
  const host =
    headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headers.get("host");
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Актуальные цена и остаток для товаров из корзины. */
export async function validateCart(
  input: CartValidateInput & { userId: string | null },
): Promise<
  { status: "ok"; lines: CartValidationLine[] } | { status: "unavailable" }
> {
  // В рантайме getProductsResult бросает CatalogUnavailableError вместо
  // статуса (чтобы деградированные ISR-страницы не попадали в кэш); корзина —
  // динамическая, поэтому здесь ловим и отвечаем graceful-деградацией.
  let products: Product[];
  try {
    ({ products } = await getProductsResult());
  } catch (error) {
    if (error instanceof CatalogUnavailableError) {
      return { status: "unavailable" };
    }
    throw error;
  }

  const elkaKitOwner =
    input.userId && !input.kitAccessMode
      ? await hasPurchasedElkaWorkshop(input.userId)
      : false;

  const productsBySlug = new Map(products.map((p) => [p.slug, p]));
  const requested = new Map(
    input.lines.map((line) => [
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
          maxQuantity: isYearObereg2027Slug(productSlug)
            ? MAX_YEAR_OBEREG_2027_QUANTITY
            : MAX_MADE_TO_ORDER_QUANTITY,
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
        ...(isKit(product) ? { kit: true } : {}),
      };
    },
  );
  return { status: "ok", lines };
}

/** Пишет изменение корзины; чужой Origin и ботов молча пропускает. */
export async function recordCartEventService(
  input: CartEventInput,
  meta: { userId: string | null; headers: Headers },
): Promise<void> {
  if (!sameOriginHeaders(meta.headers)) return;
  const visitor = await collectVisitor({ headers: meta.headers });
  if (visitor.device === "bot") return;
  await recordCartEvent(input, {
    userId: meta.userId,
    visitor,
    attribution: attributionFromRequest({ headers: meta.headers }),
  });
}

/** Пишет черновик чекаута; чужой Origin и ботов молча пропускает. */
export async function saveCheckoutLeadService(
  input: CheckoutLeadInput,
  meta: { userId: string | null; headers: Headers },
): Promise<void> {
  if (!sameOriginHeaders(meta.headers)) return;
  const visitor = await collectVisitor({ headers: meta.headers });
  if (visitor.device === "bot") return;
  await recordCheckoutLead(input, {
    userId: meta.userId,
    visitor,
    attribution: attributionFromRequest({ headers: meta.headers }),
  });
}
