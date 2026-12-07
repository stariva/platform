import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { RPCHandler } from "@orpc/server/fetch";
import { ResponseHeadersHandlerPlugin } from "@orpc/server/plugins";
import type { Session } from "@stariva/auth";
import { WEB_RPC_PATH, type WebClient } from "../contract";
import { webErrorStatusMap } from "../errors";
import { createWebORPCContext, type WebServices } from "../orpc";
import { webRouter } from "../router";

/*
 * Клиент для тестов: настоящий RPCLink, но запросы уходят прямо в
 * обработчик витрины, без сети. Проверяем весь путь по проводу: доступ,
 * коды ошибок и HTTP-статусы из errorStatuses.
 *
 * Модуль тянет за собой роутер, поэтому тест импортирует его динамически,
 * уже после mock.module для сервисов.
 */

const handler = new RPCHandler(webRouter, {
  errorStatuses: webErrorStatusMap,
  plugins: [new ResponseHeadersHandlerPlugin()],
});

// Сервисы витрины по умолчанию: ничего не делают. Тест подменяет нужные
const idleServices: WebServices = {
  notifyBoostyOrder: async () => true,
  issueBoostyReceipt: async () => true,
  runWorkshopReminderSweep: async () => ({
    checked: 0,
    delivered: 0,
    failed: 0,
  }),
  runWorkshopStorageSweep: async () => ({
    deleted: 0,
    bytes: 0,
    renditions: 0,
  }),
  runNpdIssuingSweep: async () => ({ checked: 0 }),
  sweepMadeToOrderDeliveries: async () => ({
    checked: 0,
    repriced: 0,
    shipped: 0,
    failed: 0,
  }),
  syncOzonOrderDeliveryStatuses: async () => ({
    checked: 0,
    transitioned: 0,
    notified: 0,
    failed: 0,
    sellerConfigured: false,
    businessConfigured: false,
  }),
  syncEmailEvents: async () => ({
    configured: false,
    read: 0,
    stored: 0,
    rejected: 0,
    suppressed: 0,
    updated: 0,
  }),
  issueFormToken: async () => "form-token",
  subscribeToNewsletter: async () => {},
  cart: {
    validate: async () => ({ status: "unavailable" }),
    recordEvent: async () => {},
  },
  catchGame: {
    leaderboard: async () => ({ entries: [], totalPlayers: 0 }),
    register: async () => "nickname_taken",
    me: async () => null,
    startRound: async () => null,
    finishRound: async () => "invalid_round",
  },
  account: {
    setPassword: async () => ({ status: "unauthorized" }),
  },
  workshops: {
    activateBoosty: async () => ({ status: "unavailable" }),
    redeem: async () => ({ status: "not_found" }),
    createPayment: async () => ({ status: "payments_unavailable" }),
  },
  customOrders: {
    isAccepting: () => true,
    save: async () => ({ id: "request-id", number: 1 }),
    dispatchLater: () => {},
  },
  workshopFiles: {
    signLessonVideo: async () => ({
      status: "ok",
      url: "https://storage.example.test/lesson.mp4",
      type: "mp4",
      expiresIn: 900,
    }),
    signMaterial: async () => ({
      status: "ok",
      url: "https://storage.example.test/brief.pdf",
    }),
  },
  orders: {
    view: async () => null,
    updateDetails: async () => "not_found",
    updateDeliveryPoint: async () => "not_found",
    startPayment: async () => ({ status: "not_found" }),
  },
  checkout: {
    saveLead: async () => {},
    checkPhone: async () => ({ status: "unconfigured" }),
    quote: async () => ({ status: "unconfigured" }),
    create: async () => ({ status: "unconfigured" }),
    checkInstantMadeToOrderPhone: async () => ({ status: "unconfigured" }),
    quoteInstantMadeToOrder: async () => ({ status: "unconfigured" }),
    validateInstantMadeToOrderPromo: async () => ({ status: "check_failed" }),
    createInstantMadeToOrder: async () => ({ status: "unconfigured" }),
    requestMadeToOrder: async () => ({ status: "check_failed" }),
  },
  revalidatePaths: () => {},
  notifyWorkshopReview: () => {},
};

let lastResponseStatus = 0;
let lastResponse: Response | null = null;

/** HTTP-статус последнего ответа обработчика. */
export function lastStatus(): number {
  return lastResponseStatus;
}

/** Set-Cookie последнего ответа обработчика. */
export function lastSetCookies(): string[] {
  return lastResponse?.headers.getSetCookie() ?? [];
}

export interface WireClientOptions {
  /** Заголовок Authorization: секрет воркера или админки. */
  authorization?: string;
  services?: Partial<WebServices>;
  /** Сессия покупателя; по умолчанию — не вошёл. */
  session?: Session | null;
}

export function wireClient(options: WireClientOptions = {}): WebClient {
  return createORPCClient(
    new RPCLink({
      origin: "https://example.test",
      url: WEB_RPC_PATH,
      headers: options.authorization
        ? { authorization: options.authorization }
        : {},
      fetch: async (url, init) => {
        const request = new Request(url, init);
        const { matched, response } = await handler.handle(request, {
          prefix: WEB_RPC_PATH,
          context: createWebORPCContext({
            headers: request.headers,
            services: { ...idleServices, ...options.services },
            getSession: async () => options.session ?? null,
          }),
        });
        const result = matched ? response : new Response(null, { status: 404 });
        lastResponseStatus = result.status;
        lastResponse = result;
        return result;
      },
    }),
  );
}
