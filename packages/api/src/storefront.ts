import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { TimeoutLinkPlugin } from "@orpc/client/plugins";
import { env, logger } from "@stariva/config";
import type {
  MadeToOrderDeliverySweepResult,
  OzonReviewSyncResult,
  WebClient,
} from "@stariva/web-api/contract";
import { WEB_RPC_PATH } from "@stariva/web-api/contract";

/** Адрес витрины и общий секрет; null без настроек или не по HTTPS. */
function storefrontTarget() {
  const baseUrl = env.STOREFRONT_URL;
  const secret = env.REVALIDATE_SECRET;
  if (!baseUrl || !secret) return null;
  const url = new URL(baseUrl);
  if (url.protocol !== "https:") return null;
  return { origin: url.origin, secret };
}

/** Типизированный клиент API витрины (@stariva/web-api) с секретом админки. */
function storefrontApi(timeoutMs: number): WebClient | null {
  const target = storefrontTarget();
  if (!target) return null;
  return createORPCClient(
    new RPCLink({
      origin: target.origin,
      url: WEB_RPC_PATH,
      headers: { authorization: `Bearer ${target.secret}` },
      plugins: [new TimeoutLinkPlugin({ timeout: timeoutMs })],
    }),
  );
}

/** После ручной сверки Boosty отправляет покупателю письмо со ссылкой входа. */
export async function notifyBoostyOrder(orderId: string): Promise<boolean> {
  try {
    const api = storefrontApi(15_000);
    if (!api) return false;
    return (await api.admin.notifyBoostyOrder({ orderId })).sent;
  } catch (error) {
    logger.warn("storefront.boosty_notify.failed", {
      orderId,
      error: String(error),
    });
    return false;
  }
}

/**
 * После сверки Boosty выписывает чек НПД, как при оплате ЮKassa: чек уходит
 * в «Мой налог» и ждёт отправки из карточки заказа. false — сбой связи:
 * мастер привяжет чек ссылкой вручную.
 */
export async function issueBoostyReceipt(orderId: string): Promise<boolean> {
  try {
    const api = storefrontApi(20_000);
    if (!api) return false;
    return (await api.admin.issueBoostyReceipt({ orderId })).issued;
  } catch (error) {
    logger.warn("storefront.boosty_receipt.failed", {
      orderId,
      error: String(error),
    });
    return false;
  }
}

/**
 * Просит витрину продублировать остаток товаров на FBS-склад Ozon (и скрыть
 * готовые изделия с витрины Ozon либо показать те, что продаются и там): без
 * остатка на Ozon Ozon Доставка их не отправит. Ключи Seller API есть только у витрины, поэтому идём через неё.
 * Возвращает false, если остаток в Ozon обновить не удалось.
 *
 * `visibilityOnly` — поменять только видимость на витрине Ozon: остаток
 * Ozon принимает не чаще раза в 30 секунд на товар и склад.
 */
export async function pushStorefrontStockToOzon(
  slugs: string[],
  options: { visibilityOnly?: boolean } = {},
): Promise<boolean> {
  const visibilityOnly = options.visibilityOnly === true;
  if (slugs.length === 0) return false;
  try {
    const api = storefrontApi(30_000);
    if (!api) {
      logger.warn("storefront.ozon_stock.not_configured");
      return false;
    }
    const data = await api.admin.ozon.pushStock({
      slugs,
      ...(visibilityOnly && { visibilityOnly }),
    });
    if (
      data.failed.length > 0 ||
      !slugs.every((slug) => data.syncedSlugs.includes(slug)) ||
      (!visibilityOnly && data.updated.length < new Set(slugs).size)
    ) {
      logger.warn("storefront.ozon_stock.rejected", { failed: data.failed });
      return false;
    }
    return true;
  } catch (error) {
    logger.warn("storefront.ozon_stock.failed", {
      code: error instanceof ORPCError ? error.code : undefined,
      error: String(error),
    });
    return false;
  }
}

/**
 * Кнопка «Создать отправления Ozon» в админке: просит витрину догнать заказы
 * под заказ после сбоя Ozon Доставки — заменить цены-заглушки до оплаты и
 * создать зависшие отправления. null — витрина не настроена или не
 * ответила: мастер увидит предупреждение и попробует ещё раз.
 */
export async function sweepStorefrontOzonDeliveries(): Promise<MadeToOrderDeliverySweepResult | null> {
  try {
    // Каждая зависшая посылка может ждать ответа Ozon до минуты: прогон
    // бывает долгим, таймаут щедрый
    const api = storefrontApi(240_000);
    if (!api) {
      logger.warn("storefront.ozon_sweep.not_configured");
      return null;
    }
    return await api.admin.madeToOrder.sweep();
  } catch (error) {
    logger.warn("storefront.ozon_sweep.failed", { error: String(error) });
    return null;
  }
}

export type StorefrontOzonReviewSyncError =
  | "not_configured"
  | "request_failed"
  | "unreachable";

export interface StorefrontOzonReviewSyncResponse {
  result: OzonReviewSyncResult | null;
  error: StorefrontOzonReviewSyncError | null;
  errorMessage: string | null;
}

function ozonReviewSyncFailure(
  error: StorefrontOzonReviewSyncError,
  errorMessage: string,
): StorefrontOzonReviewSyncResponse {
  return { result: null, error, errorMessage };
}

/**
 * Кнопка синхронизации отзывов в админке: ключи Seller API есть только у
 * витрины, поэтому она читает отзывы Ozon и пишет их в общую БД. Тип ошибки
 * сохраняем: отказ Ozon, отсутствующая настройка и недоступная витрина требуют
 * разных действий от администратора.
 */
export async function syncStorefrontOzonReviews(): Promise<StorefrontOzonReviewSyncResponse> {
  try {
    // Первый прогон дотягивает видео и фото к уже импортированным отзывам,
    // поэтому при большой истории может идти заметно дольше обычной правки
    const api = storefrontApi(240_000);
    if (!api) {
      logger.warn("storefront.ozon_reviews.not_configured");
      return ozonReviewSyncFailure(
        "not_configured",
        "storefront_not_configured",
      );
    }
    return {
      result: await api.admin.ozon.syncReviews(),
      error: null,
      errorMessage: null,
    };
  } catch (error) {
    const code = error instanceof ORPCError ? error.code : undefined;
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.warn("storefront.ozon_reviews.failed", {
      code,
      error: String(error),
    });
    if (code === "OZON_REQUEST_FAILED") {
      return ozonReviewSyncFailure("request_failed", errorMessage);
    }
    if (
      code === "OZON_NOT_CONFIGURED" ||
      code === "ADMIN_NOT_CONFIGURED" ||
      code === "UNAUTHORIZED"
    ) {
      return ozonReviewSyncFailure("not_configured", errorMessage);
    }
    return ozonReviewSyncFailure("unreachable", errorMessage);
  }
}

/**
 * Просит витрину (stariva.ru) сбросить кэш страниц после правок каталога.
 * Без настроек или при сбое — только предупреждение: страницы товаров всё
 * равно обновятся сами в течение часа.
 */
export async function revalidateStorefront(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return false;
  try {
    const api = storefrontApi(5000);
    if (!api) {
      logger.warn("storefront.revalidate.not_configured");
      return false;
    }
    await api.admin.revalidate({ paths: [...new Set(paths)] });
    return true;
  } catch (error) {
    logger.warn("storefront.revalidate.failed", {
      code: error instanceof ORPCError ? error.code : undefined,
      error: String(error),
    });
    return false;
  }
}
