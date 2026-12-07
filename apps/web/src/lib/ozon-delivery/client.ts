import { logger } from "@stariva/config";
import { ozonFetch } from "@stariva/web-api/ozon-fetch";
import { z } from "zod";
import {
  getOzonDeliveryToken,
  invalidateOzonDeliveryToken,
  isOzonDeliveryConfigured,
} from "./auth";
import { createBreaker } from "./breaker";
import { withDeadline } from "./deadline";
import {
  isInfrastructureStatus,
  isOzonInfrastructureError,
  OzonDeliveryError,
} from "./errors";
import { normalizePointInfo, pointInfoSchema } from "./point-info";
import {
  type CheckoutSplit,
  type CreateOrderRequest,
  type CreateOrderResponse,
  type DeliveryCheckoutRequest,
  type DeliveryCheckoutResponse,
  type DeliveryCheckResponse,
  type DeliverySelection,
  type PickupPoint,
  type PickupPointLocation,
  POSTAMAT_UNAVAILABLE_REASON,
  type Posting,
} from "./types";

export { isOzonDeliveryConfigured };

const BASE_URL = "https://api-seller.ozon.ru";
const positiveInteger = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);
const isoDate = z.string().datetime({ offset: true });
const moneySchema = z.object({
  amount: z.string().regex(/^\d+(?:\.\d{1,2})?$/),
  currency: z.literal("RUB"),
});

const deliveryCheckSchema = z.object({ is_possible: z.boolean() });
// Список пунктов по всей стране — десятки тысяч элементов. Поэлементная
// zod-схема строила бы полную копию массива и на пике выбивала под по
// памяти, поэтому здесь проверяем только оболочку, а точки — вручную.
const pickupPointListSchema = z.object({ points: z.array(z.unknown()) });
const pointInfoResponseSchema = z.object({
  points: z.array(pointInfoSchema),
});
const POINT_INFO_BATCH_SIZE = 100;
// Без таймаута зависший Ozon держит запрос покупателя бесконечно. Список
// пунктов по всей стране тяжёлый, поэтому ему отведено больше времени.
const REQUEST_TIMEOUT_MS = 30_000;
// Покупатель ждёт ответа на странице оформления — отвечаем быстро и отказом
const INTERACTIVE_TIMEOUT_MS = 8_000;
const POINT_LIST_TIMEOUT_MS = 60_000;
const postamatSplitSchema = z.object({
  delivery_method: z.object({ delivery_type: z.literal("POSTAMAT") }),
});
// Сплит, который Ozon не может доставить, приходит без способа доставки
// и с warehouse_id = 0 — такие сплиты отбрасываются в checkout().
const checkoutSplitsSchema = z.object({
  splits: z.array(
    z.object({
      commissions: z.object({ total: moneySchema }).nullable().optional(),
      delivery_method: z
        .object({
          id: positiveInteger,
          delivery_type: z.enum(["COURIER", "PVZ"]),
          unavailable_reason: z.string().optional(),
          timeslots: z
            .array(
              z.object({
                timeslot_id: positiveInteger,
                logistic_date_range: z.object({ from: isoDate, to: isoDate }),
              }),
            )
            .nullish()
            .transform((timeslots) => timeslots ?? []),
        })
        .nullable()
        .optional(),
      delivery_schema: z.enum(["FBO", "FBS", "UNSPECIFIED"]),
      items: z.array(
        z.object({ sku: positiveInteger, quantity: positiveInteger }),
      ),
      unavailable_reason: z.string().optional(),
      warehouse_id: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    }),
  ),
});
// POSTAMAT означает отказ для всего заказа, даже если другие поля ответа
// неполные. Разбираем комиссии и таймслоты только для остальных ответов.
const checkoutResponseSchema = z
  .object({ splits: z.array(z.unknown()) })
  .transform((data) =>
    data.splits.some((split) => postamatSplitSchema.safeParse(split).success)
      ? null
      : data,
  )
  .pipe(z.union([z.null(), checkoutSplitsSchema]));
const createOrderResponseSchema = z.object({
  order_number: z.string().min(1),
  postings: z.array(z.string().min(1)),
});
const postingSchema = z.object({
  result: z.object({
    posting_number: z.string().min(1),
    status: z.string().min(1),
    substatus: z.string().nullish(),
    in_process_at: isoDate,
  }),
});
const cancelOrderResponseSchema = z.object({ message: z.string().optional() });

// Общий предохранитель на процесс: когда Ozon лежит, покупатель не ждёт
// таймаут на каждом клике, а сразу получает ручную доставку.
const breaker = createBreaker({ threshold: 3, cooldownMs: 30_000 });

interface OzonRequestOptions {
  timeoutMs?: number;
  /**
   * Запрос покупателя до оплаты: с коротким таймаутом, и при открытом
   * предохранителе не уходит в Ozon. Остальные (создание заказа после оплаты,
   * отмена) работают всегда и с длинным таймаутом.
   */
  guarded?: boolean;
}

async function ozonDeliveryFetch<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  options: OzonRequestOptions = {},
): Promise<T> {
  const guarded = options.guarded ?? false;
  if (guarded && breaker.isOpen()) {
    throw new OzonDeliveryError("ozon_delivery_circuit_open", true);
  }
  try {
    const result = await requestOzon(path, body, schema, {
      ...options,
      timeoutMs:
        options.timeoutMs ??
        (guarded ? INTERACTIVE_TIMEOUT_MS : REQUEST_TIMEOUT_MS),
    });
    breaker.recordSuccess();
    return result;
  } catch (error) {
    // Отказ по существу — Ozon жив и ответил, предохранитель это не трогает
    if (isOzonInfrastructureError(error)) breaker.recordFailure();
    else breaker.recordSuccess();
    throw error;
  }
}

async function requestOzon<T>(
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  { timeoutMs }: { timeoutMs: number },
): Promise<T> {
  // Один срок на всё: получение токена, сам запрос, чтение тела и повтор
  // после 401. Сигнал действует и на чтение тела: зависший ответ тоже оборвётся.
  const signal = AbortSignal.timeout(timeoutMs);
  const timedOut = () =>
    new OzonDeliveryError(
      `ozon_delivery_request_failed_network: timeout after ${timeoutMs} ms`,
      true,
    );
  // 401 = токен протух раньше срока из кэша: сбрасываем его и повторяем один
  // раз с новым. Ozon отверг запрос до обработки, дубля заказа не будет.
  for (let attempt = 0; ; attempt++) {
    // Обновление токена общее для всех запросов: ждём его не дольше срока,
    // но не отменяем — им пользуются и другие покупатели
    const token = await withDeadline(getOzonDeliveryToken(), signal, timedOut);
    let res: Response;
    try {
      res = await ozonFetch(`${BASE_URL}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      throw new OzonDeliveryError(
        `ozon_delivery_request_failed_network: ${String(error)}`,
        true,
      );
    }

    if (res.status === 401 && attempt === 0) {
      console.warn(
        `[ozon-delivery] ${path}: 401, сбрасываем access_token и повторяем`,
      );
      invalidateOzonDeliveryToken(token);
      continue;
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new OzonDeliveryError(
        `ozon_delivery_request_failed_${res.status}: ${detail}`,
        isInfrastructureStatus(res.status),
        res.status,
      );
    }

    let json: unknown;
    try {
      json = await res.json();
    } catch (error) {
      throw new OzonDeliveryError(
        `ozon_delivery_request_failed_network: ${String(error)}`,
        true,
      );
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      // Ozon ответил не по контракту — для покупателя это тот же сбой связи
      throw new OzonDeliveryError(
        `ozon_delivery_bad_response: ${parsed.error.message}`,
        true,
      );
    }
    return parsed.data;
  }
}

function deliveryPayload(delivery: DeliverySelection) {
  if (delivery.method === "pickup") {
    const pointId = Number(delivery.pointId);
    if (!Number.isSafeInteger(pointId) || pointId <= 0) {
      throw new Error("ozon_delivery_invalid_pickup_point");
    }
    return { pick_up: { map_point_id: pointId } };
  }

  return {
    courier: {
      coordinates: {
        latitude: delivery.latitude,
        longitude: delivery.longitude,
      },
    },
  };
}

function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!/^\d{10,15}$/.test(digits)) {
    throw new Error("ozon_delivery_invalid_phone");
  }
  return digits;
}

function rublesToKopecks(value: string): number {
  const kopecks = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(kopecks) || kopecks < 0) {
    throw new Error("ozon_delivery_invalid_price");
  }
  return kopecks;
}

export async function checkDeliveryAvailable(
  phone: string,
): Promise<DeliveryCheckResponse> {
  const data = await ozonDeliveryFetch(
    "/v1/delivery/check",
    { client_phone: normalizePhone(phone) },
    deliveryCheckSchema,
    { guarded: true },
  );
  return { available: data.is_possible };
}

// Ozon отдаёт здесь только id и координаты — адрес, режим работы и
// остальное берутся из getPickupPointsInfo.
export async function listPickupPoints(): Promise<PickupPointLocation[]> {
  const data = await ozonDeliveryFetch(
    "/v1/delivery/point/list",
    {},
    pickupPointListSchema,
    { guarded: true, timeoutMs: POINT_LIST_TIMEOUT_MS },
  );
  const locations: PickupPointLocation[] = [];
  for (const raw of data.points) {
    const point = raw as {
      map_point_id?: unknown;
      coordinate?: { lat?: unknown; long?: unknown } | null;
    } | null;
    const id = point?.map_point_id;
    const lat = point?.coordinate?.lat;
    const long = point?.coordinate?.long;
    if (
      !Number.isSafeInteger(id) ||
      (id as number) <= 0 ||
      typeof lat !== "number" ||
      typeof long !== "number" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(long)
    ) {
      continue;
    }
    locations.push({ id: String(id), latitude: lat, longitude: long });
  }
  return locations;
}

/**
 * Подробности о пунктах выдачи (не больше 100 id за запрос к Ozon).
 * В `unavailable` попадают пункты, которые Ozon вернул выключенными
 * или без адреса — показывать их покупателю нельзя.
 */
export async function getPickupPointsInfo(
  ids: string[],
  knownLocations?: Map<string, PickupPointLocation>,
): Promise<{ points: PickupPoint[]; unavailable: string[] }> {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += POINT_INFO_BATCH_SIZE) {
    batches.push(ids.slice(i, i + POINT_INFO_BATCH_SIZE));
  }
  const responses = await Promise.all(
    batches.map((batch) =>
      ozonDeliveryFetch(
        "/v1/delivery/point/info",
        { map_point_ids: batch },
        pointInfoResponseSchema,
        { guarded: true },
      ),
    ),
  );

  const points: PickupPoint[] = [];
  const found = new Set<string>();
  for (const info of responses.flatMap((response) => response.points)) {
    const point =
      info.enabled === false
        ? null
        : normalizePointInfo(
            info,
            knownLocations?.get(String(info.delivery_method.map_point_id)),
          );
    if (!point) continue;
    points.push(point);
    found.add(point.id);
  }
  return { points, unavailable: ids.filter((id) => !found.has(id)) };
}

export async function checkout(
  request: DeliveryCheckoutRequest,
): Promise<DeliveryCheckoutResponse> {
  const data = await ozonDeliveryFetch(
    "/v2/delivery/checkout",
    {
      buyer_phone: normalizePhone(request.buyerPhone),
      delivery_schema: "MIX",
      delivery_type: deliveryPayload(request.delivery),
      items: request.items,
    },
    checkoutResponseSchema,
    { guarded: true },
  );

  // Seller API формально возвращает POSTAMAT, но такой split не подходит
  // для /v2/order/create: у него нет обязательного таймслота. Не предлагаем
  // покупателю точку, доставку в которую нельзя корректно оформить.
  if (data === null) {
    logger.warn("ozon_delivery.checkout.postamat_unsupported", {
      pointId:
        request.delivery.method === "pickup"
          ? request.delivery.pointId
          : undefined,
    });
    return {
      available: false,
      reason: POSTAMAT_UNAVAILABLE_REASON,
      deliveryPriceKopecks: 0,
      splits: [],
    };
  }

  const splits: CheckoutSplit[] = [];
  for (const split of data.splits) {
    const method = split.delivery_method;
    const timeslot = method?.timeslots[0];
    if (
      split.delivery_schema === "UNSPECIFIED" ||
      (split.unavailable_reason !== undefined &&
        split.unavailable_reason !== "UNSPECIFIED") ||
      !method ||
      (method.unavailable_reason !== undefined &&
        method.unavailable_reason !== "UNSPECIFIED") ||
      split.warehouse_id <= 0 ||
      !split.commissions ||
      !timeslot
    ) {
      continue;
    }
    splits.push({
      deliverySchema: split.delivery_schema,
      warehouseId: split.warehouse_id,
      items: split.items,
      deliveryMethod: {
        id: method.id,
        type: method.delivery_type,
        timeslotId: timeslot.timeslot_id,
        logisticDateFrom: timeslot.logistic_date_range.from,
        logisticDateTo: timeslot.logistic_date_range.to,
        priceKopecks: rublesToKopecks(split.commissions.total.amount),
      },
    });
  }

  const requested = new Map(
    request.items.map((item) => [item.sku, item.quantity]),
  );
  const quoted = new Map<number, number>();
  for (const split of splits) {
    for (const item of split.items) {
      quoted.set(item.sku, (quoted.get(item.sku) ?? 0) + item.quantity);
    }
  }
  const available =
    splits.length > 0 &&
    requested.size === quoted.size &&
    [...requested].every(([sku, quantity]) => quoted.get(sku) === quantity);
  if (!available) {
    // OUT_OF_STOCK здесь чаще всего значит, что остаток не дошёл до склада Ozon
    logger.warn("ozon_delivery.checkout.unavailable", {
      splits: data.splits.map((split) => ({
        skus: split.items.map((item) => item.sku),
        reason: [
          split.unavailable_reason,
          split.delivery_method?.unavailable_reason,
        ].find((reason) => reason !== undefined && reason !== "UNSPECIFIED"),
      })),
    });
  }
  return {
    available,
    reason: available ? undefined : "Доставка выбранных товаров недоступна",
    deliveryPriceKopecks: available
      ? splits.reduce(
          (sum, split) => sum + split.deliveryMethod.priceKopecks,
          0,
        )
      : 0,
    splits: available ? splits : [],
  };
}

function splitName(name: string): { firstName: string; lastName: string } {
  const [firstName = "", ...rest] = name.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") || firstName };
}

function pricePayload(kopecks: number) {
  return {
    currency_code: "RUB",
    units: Math.floor(kopecks / 100),
    nanos: (kopecks % 100) * 10_000_000,
  };
}

export async function createOzonDeliveryOrder(
  request: CreateOrderRequest,
): Promise<CreateOrderResponse> {
  if (request.delivery.method === "courier") {
    throw new Error("ozon_delivery_courier_order_not_supported");
  }

  const recipient = splitName(request.recipient.name);
  const recipientPhone = normalizePhone(request.recipient.phone);
  const prices = new Map(request.items.map((item) => [item.sku, item.price]));
  const schemas = new Set(request.checkout.splits.map((s) => s.deliverySchema));
  const data = await ozonDeliveryFetch(
    "/v2/order/create",
    {
      buyer: {
        first_name: recipient.firstName,
        last_name: recipient.lastName,
        phone: recipientPhone,
      },
      recipient: {
        recipient_first_name: recipient.firstName,
        recipient_last_name: recipient.lastName,
        recipient_phone: recipientPhone,
      },
      delivery: deliveryPayload(request.delivery),
      delivery_schema: schemas.size === 1 ? [...schemas][0] : "MIX",
      splits: request.checkout.splits.map((split) => ({
        warehouse_id: split.warehouseId,
        delivery_method: {
          delivery_method_id: split.deliveryMethod.id,
          delivery_type: split.deliveryMethod.type,
          timeslot_id: split.deliveryMethod.timeslotId,
          logistic_date_range: {
            from: split.deliveryMethod.logisticDateFrom,
            to: split.deliveryMethod.logisticDateTo,
          },
          price: pricePayload(split.deliveryMethod.priceKopecks),
        },
        items: split.items.map((item) => {
          const price = prices.get(item.sku);
          if (price === undefined) throw new Error("ozon_delivery_unknown_sku");
          return { ...item, price: pricePayload(price) };
        }),
      })),
    },
    createOrderResponseSchema,
  );
  return { orderId: data.order_number, postingNumbers: data.postings };
}

export async function getFbsPosting(postingNumber: string): Promise<Posting> {
  const data = await ozonDeliveryFetch(
    "/v3/posting/fbs/get",
    { posting_number: postingNumber },
    postingSchema,
  );
  return {
    postingNumber: data.result.posting_number,
    status: data.result.status,
    substatus: data.result.substatus ?? null,
    updatedAt: data.result.in_process_at,
  };
}

export async function getFboPosting(postingNumber: string): Promise<Posting> {
  const data = await ozonDeliveryFetch(
    "/v2/posting/fbo/get",
    { posting_number: postingNumber },
    postingSchema,
  );
  return {
    postingNumber: data.result.posting_number,
    status: data.result.status,
    substatus: data.result.substatus ?? null,
    updatedAt: data.result.in_process_at,
  };
}

export async function cancelOzonDeliveryOrder(
  orderNumber: string,
  reasonId: number,
): Promise<void> {
  await ozonDeliveryFetch(
    "/v1/order/cancel",
    { order_number: orderNumber, reason_id: reasonId },
    cancelOrderResponseSchema,
  );
}
