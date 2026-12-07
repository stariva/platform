import { implement } from "@orpc/server";
import type { ResponseHeadersHandlerPluginContext } from "@orpc/server/plugins";
import type { Session } from "@stariva/auth";
import { logger } from "@stariva/config";
import {
  type ActivateBoostyInput,
  type CartEventInput,
  type CartValidateInput,
  type CartValidationLine,
  type CatchGameFinishRoundInput,
  type CatchGameLeaderboard,
  type CatchGamePlayer,
  type CheckoutLeadInput,
  type CheckoutQuote,
  type CreatedOrder,
  type CreateInstantMadeToOrderInput,
  type CreateOrderInput,
  type CreateWorkshopPaymentInput,
  type CustomOrderRequest,
  type EmailEventsSyncResult,
  type InstantMadeToOrderQuote,
  type InstantPromoValidation,
  type LessonVideoResult,
  type MadeToOrderDeliverySweepResult,
  type MadeToOrderRequest,
  type MadeToOrderRequested,
  type MaterialUrlResult,
  type OrderDetails,
  type OrderView,
  type OzonOrderDeliverySyncResult,
  type PhoneCheck,
  type QuoteInput,
  type RedeemWorkshopInput,
  type ReminderSweepResult,
  type ValidateInstantPromoInput,
  type WorkshopReview,
  webContract,
} from "./contract";
import type { WorkshopStorageSweepResult } from "./services/workshop-storage/sweep";

/** Публичный турнир ловилки: хранение игроков и серверных раундов живёт в витрине. */
export interface CatchGameServices {
  leaderboard: (input: { limit: number }) => Promise<CatchGameLeaderboard>;
  register: (input: { nickname: string }) => Promise<
    | {
        playerToken: string;
        player: CatchGamePlayer;
        leaderboard: CatchGameLeaderboard;
      }
    | "nickname_taken"
  >;
  me: (input: { playerToken: string }) => Promise<{
    player: CatchGamePlayer;
    leaderboard: CatchGameLeaderboard;
  } | null>;
  startRound: (input: { playerToken: string }) => Promise<{
    roundId: string;
    seed: number;
    durationMs: number;
    startedAt: string;
    expiresAt: string;
  } | null>;
  finishRound: (input: CatchGameFinishRoundInput) => Promise<
    | {
        player: CatchGamePlayer;
        rank: number;
        newBest: boolean;
        leaderboard: CatchGameLeaderboard;
      }
    | "player_not_found"
    | "invalid_round"
  >;
}

/**
 * Логика, которая пока живёт в витрине и тянет за собой её модули (письма,
 * Telegram, заказы). Витрина передаёт её в контекст, процедуры только зовут.
 */
export interface WebServices {
  notifyBoostyOrder: (orderId: string) => Promise<boolean>;
  /** Чек Boosty-покупки: apps/web/src/lib/workshops/boosty-receipt.ts */
  issueBoostyReceipt: (orderId: string) => Promise<boolean>;
  /** Рассылка о мастер-классах: apps/web/src/lib/workshops/notifications.ts */
  runWorkshopReminderSweep: () => Promise<ReminderSweepResult>;
  /** Чистка витрины: удаление мусора в памяти от заменённых видео и нарезок. */
  runWorkshopStorageSweep: (options?: {
    dryRun?: boolean;
  }) => Promise<WorkshopStorageSweepResult>;
  /** Проверка зависших заявок НПД без повторного запроса в ФНС. */
  runNpdIssuingSweep: () => Promise<{ checked: number }>;
  /**
   * Догонялка сбоев Ozon Доставки: цена-заглушка до оплаты и отправления
   * оплаченных заказов. apps/web/src/lib/commerce/made-to-order-shipment.ts.
   * Кнопка в админке зовёт полный прогон, крон воркера — только пульс.
   */
  sweepMadeToOrderDeliveries: (options?: {
    orders?: boolean;
  }) => Promise<MadeToOrderDeliverySweepResult>;
  /**
   * Опрос статусов активных отправлений Ozon и письма покупателям:
   * apps/web/src/lib/commerce/ozon-delivery-sync.ts.
   */
  syncOzonOrderDeliveryStatuses: () => Promise<OzonOrderDeliverySyncResult>;
  /** События доставки Postbox из Data Streams: @stariva/emails (postbox-sync). */
  syncEmailEvents: () => Promise<EmailEventsSyncResult>;
  /** Токен антиспама для форм входа: секрет better-auth живёт в витрине. */
  issueFormToken: () => Promise<string>;
  /** Уведомление мастеру о подписке: apps/web/src/lib/newsletter.ts */
  subscribeToNewsletter: (email: string, source?: string) => Promise<void>;
  customOrders: CustomOrderServices;
  cart: CartServices;
  catchGame: CatchGameServices;
  account: AccountServices;
  workshops: WorkshopPurchaseServices;
  workshopFiles: WorkshopFileServices;
  orders: OrderServices;
  checkout: CheckoutServices;
  /** Сброс кэша страниц Next: revalidatePath живёт в витрине. */
  revalidatePaths: (paths: string[]) => void;
  /**
   * Мастеру: покупатель оставил или изменил отзыв о мастер-классе, его пора
   * проверить. Уходит после ответа, сбой — только в лог.
   */
  notifyWorkshopReview: (notice: WorkshopReviewNotice) => void;
}

export interface WorkshopReviewNotice {
  workshopSlug: string;
  workshopTitle: string;
  email: string;
  /** false — автор изменил уже оставленный отзыв */
  created: boolean;
  review: WorkshopReview;
}

/**
 * Видео и файлы мастер-классов: каталог курсов, журнал просмотров и подпись
 * HLS-пропуска живут в витрине (apps/web/src/lib/workshops/signed-media.ts).
 */
export interface WorkshopFileServices {
  /**
   * Ссылка на видео урока. Заголовки нужны для IP, user-agent и cookie
   * сессии, к которой привязан HLS-пропуск.
   */
  signLessonVideo: (input: {
    slug: string;
    lessonId: string;
    userId: string | null;
    headers: Headers;
  }) => Promise<LessonVideoResult>;
  /** Ссылка на PDF-материал курса. */
  signMaterial: (input: {
    slug: string;
    key: string;
    userId: string | null;
  }) => Promise<MaterialUrlResult>;
}

/** Результат начала оплаты; ошибки процедура превращает в типизированные. */
export type OrderPaymentResult =
  | { status: "ok"; confirmationUrl: string }
  | { status: "not_found" }
  | { status: "unavailable" }
  | { status: "nothing_to_pay" }
  | { status: "overdue" }
  // Доплата, а пункт выдачи не выбран и доставка не посчитана
  | { status: "delivery_point_required" }
  | { status: "failed" };

/**
 * Гостевые заказы: база, ЮKassa, Ozon Доставка и уведомления мастеру живут
 * в витрине (apps/web/src/lib/commerce/order-services.ts). Заказ подтверждается
 * телефоном: чужой или несовпавший телефон — `not_found`, как и нет заказа.
 */
export interface OrderServices {
  /** Заказ глазами покупателя; null — нет заказа или телефон не совпал. */
  view: (input: {
    orderId: string;
    phone: string;
  }) => Promise<OrderView | null>;
  /** `locked` — мастер уже согласовал заявку, дополнять поздно. */
  updateDetails: (
    input: OrderDetails & { orderId: string; phone: string },
  ) => Promise<"ok" | "not_found" | "locked">;
  /**
   * Покупатель выбрал пункт при доплате: сохраняет его и считает доставку
   * Ozon. `locked` — выбирать пункт сейчас нельзя, `unavailable` — Ozon не
   * принимает в этот пункт такую посылку, `quote_failed` — временный сбой,
   * повтор может помочь, `quote_unavailable` — расчёт не выйдет, мастер знает.
   */
  updateDeliveryPoint: (input: {
    orderId: string;
    phone: string;
    pointId: string;
  }) => Promise<
    | "ok"
    | "not_found"
    | "locked"
    | "unavailable"
    | "quote_failed"
    | "quote_unavailable"
  >;
  /** Заголовки нужны, чтобы собрать адрес возврата, если он не задан в окружении. */
  startPayment: (input: {
    orderId: string;
    phone: string;
    returnTo?: "order" | "account";
    headers: Headers;
  }) => Promise<OrderPaymentResult>;
}

/**
 * Общие отказы оформления. Корзина живёт в браузере, поэтому товар могут
 * раскупить или снять с продажи, пока он в ней лежит.
 */
export type CheckoutRejection =
  | { status: "items_unavailable"; unavailableProductSlugs: string[] }
  | { status: "check_failed" };

/**
 * Отказы расчёта и проверки промокода: до создания заказа промокод ещё не
 * применяется, поэтому `promo_code_invalid` здесь невозможен.
 */
export type InstantQuoteRejection =
  | CheckoutRejection
  | {
      status: "minimum_order_not_met";
      minimum: number;
      quantity: number;
    };

/** Отказы мгновенного новогоднего оформления. */
export type InstantCheckoutRejection =
  | InstantQuoteRejection
  | { status: "order_total_changed" }
  | { status: "promo_code_invalid"; reason: string };

/** Первый пароль и другие операции аккаунта через better-auth витрины. */
export interface AccountServices {
  setPassword: (
    input: { newPassword: string },
    meta: { headers: Headers },
  ) => Promise<
    | { status: "ok" }
    | { status: "unauthorized" }
    | { status: "failed"; message: string; statusCode?: number }
  >;
}

export type BoostyActivationResult =
  | { status: "ok"; queued: boolean }
  | { status: "rate_limited" }
  | { status: "unavailable" };

export type RedeemWorkshopResult =
  | { status: "activated"; coursePath: string }
  | { status: "sent"; email: string; title: string }
  | { status: "invalid_code" }
  | { status: "missing_email" }
  | { status: "consent_required" }
  | { status: "rate_limited" }
  | { status: "not_found" }
  | { status: "unavailable" }
  | {
      status: "used";
      alreadyOwned: boolean;
      message: string;
      coursePath?: string;
    };

export type CreateWorkshopPaymentResult =
  | { status: "free"; emailSent: boolean }
  | { status: "payment"; confirmationUrl: string; orderId: string }
  | { status: "missing_email" }
  | { status: "consent_required" }
  | { status: "workshop_not_found" }
  | { status: "bundle_not_found" }
  | { status: "already_owned"; message: string }
  | { status: "boosty_unavailable" }
  | { status: "payments_unavailable" }
  | { status: "payment_link_missing" }
  | { status: "payment_failed" };

/** Покупка мастер-классов и активация Boosty/кодов: логика живёт в витрине. */
export interface WorkshopPurchaseServices {
  activateBoosty: (
    input: ActivateBoostyInput,
    meta: { headers: Headers },
  ) => Promise<BoostyActivationResult>;
  redeem: (
    input: RedeemWorkshopInput,
    meta: {
      user: { id: string; email: string } | null;
      headers: Headers;
    },
  ) => Promise<RedeemWorkshopResult>;
  createPayment: (
    input: CreateWorkshopPaymentInput,
    meta: {
      user: { id: string; email: string } | null;
      headers: Headers;
      resHeaders: Headers | undefined;
    },
  ) => Promise<CreateWorkshopPaymentResult>;
}

/** Сверка корзины с каталогом и журнал её изменений. */
export interface CartServices {
  validate: (
    input: CartValidateInput & { userId: string | null },
  ) => Promise<
    { status: "ok"; lines: CartValidationLine[] } | { status: "unavailable" }
  >;
  recordEvent: (
    input: CartEventInput,
    meta: { userId: string | null; headers: Headers },
  ) => Promise<void>;
}

/**
 * Оформление заказа: каталог, Ozon Доставка, ЮKassa, атрибуция и уведомления
 * живут в витрине (apps/web/src/lib/commerce/checkout-services.ts). Сервисы
 * сами пишут сбои в лог и возвращают отказ, процедуры превращают его в
 * типизированную ошибку.
 */
export interface CheckoutServices {
  saveLead: (
    input: CheckoutLeadInput,
    meta: { userId: string | null; headers: Headers },
  ) => Promise<void>;
  checkPhone: (
    phone: string,
  ) => Promise<
    | { status: "ok"; check: PhoneCheck }
    | { status: "unconfigured" }
    | { status: "check_failed" }
  >;
  quote: (
    input: QuoteInput,
  ) => Promise<
    | { status: "ok"; quote: CheckoutQuote }
    | { status: "unconfigured" }
    | CheckoutRejection
  >;
  /**
   * Заголовки нужны для атрибуции из cookie, данных о посетителе и адреса
   * возврата с оплаты; `userId` — вошедший покупатель.
   */
  create: (
    input: CreateOrderInput & { userId: string | null; headers: Headers },
  ) => Promise<
    | { status: "ok"; order: CreatedOrder }
    | { status: "unconfigured" }
    | { status: "delivery_unavailable" }
    | { status: "delivery_price_changed" }
    | { status: "products_price_changed" }
    | { status: "payment_failed" }
    | CheckoutRejection
  >;
  checkInstantMadeToOrderPhone: (
    phone: string,
  ) => Promise<
    | { status: "ok"; check: PhoneCheck }
    | { status: "unconfigured" }
    | { status: "check_failed" }
  >;
  quoteInstantMadeToOrder: (
    input: QuoteInput,
  ) => Promise<
    | { status: "ok"; quote: InstantMadeToOrderQuote }
    | { status: "unconfigured" }
    | InstantQuoteRejection
  >;
  validateInstantMadeToOrderPromo: (
    input: ValidateInstantPromoInput,
  ) => Promise<
    { status: "ok"; validation: InstantPromoValidation } | InstantQuoteRejection
  >;
  createInstantMadeToOrder: (
    input: CreateInstantMadeToOrderInput & {
      userId: string | null;
      headers: Headers;
    },
  ) => Promise<
    | { status: "ok"; order: CreatedOrder }
    | { status: "unconfigured" }
    | { status: "delivery_unavailable" }
    | { status: "delivery_price_changed" }
    | { status: "products_price_changed" }
    | { status: "payment_failed" }
    | InstantCheckoutRejection
  >;
  requestMadeToOrder: (
    input: MadeToOrderRequest & { userId: string | null; headers: Headers },
  ) => Promise<
    | { status: "ok"; request: MadeToOrderRequested }
    | { status: "options_unavailable" }
    | { status: "delivery_point_unavailable" }
    | CheckoutRejection
  >;
}

/** Заявки на изделия: apps/web/src/lib/custom-order */
export interface CustomOrderServices {
  /** Есть ли куда доставить уведомление о заявке (Telegram или почта). */
  isAccepting: () => boolean;
  /**
   * Сохраняет заявку и фото. Визитёра и рекламный источник витрина берёт из
   * заголовков запроса. `"conflict"` — повтор с тем же requestId, но другими
   * данными.
   */
  save: (
    request: CustomOrderRequest,
    photo: File | null,
    headers: Headers,
  ) => Promise<{ id: string; number: number } | "conflict">;
  /** Отправляет уведомление уже после ответа посетителю. */
  dispatchLater: (id: string) => void;
}

export interface CreateWebORPCContextOptions {
  /** Заголовки запроса: по ним процедуры проверяют доступ. */
  headers: Headers;
  services: WebServices;
  /**
   * Сессия покупателя. Экземпляр better-auth живёт в витрине, поэтому она
   * передаёт загрузчик, а не готовую сессию: его зовут только процедуры
   * покупателя, вызовы воркера и админки в базу за сессией не ходят.
   */
  getSession: () => Promise<Session | null>;
}

export function createWebORPCContext(opts: CreateWebORPCContextOptions) {
  return {
    headers: opts.headers,
    services: opts.services,
    getSession: opts.getSession,
  };
}

export type WebORPCContext = ReturnType<typeof createWebORPCContext> &
  ResponseHeadersHandlerPluginContext;

export const os = implement(webContract).$context<WebORPCContext>();

export const timingMiddleware = os.middleware(async ({ next, path }) => {
  const start = Date.now();
  try {
    return await next();
  } finally {
    logger.info("web_orpc.request", {
      path: path.join("."),
      durationMs: Date.now() - start,
    });
  }
});
