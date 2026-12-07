import { randomUUID } from "node:crypto";
import { db } from "@stariva/db";
import { createDatabase } from "@stariva/db/client";
import {
  type CampaignAttribution,
  productOrderItems,
  productOrderPayments,
  productOrders,
  products,
  user,
  type VisitorInfo,
  workshopAccessCodes,
  workshops,
} from "@stariva/db/schema";
import { kitCodeNote } from "@stariva/web-api";
import type { MadeToOrderParcel } from "@stariva/web-api/contract";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import type {
  DeliveryCheckoutResponse,
  DeliverySelection,
  PickupPoint,
} from "@/lib/ozon-delivery/types";
import { CatalogItemsUnavailableError } from "./catalog";
import { isElkaKitSlug } from "./elka-kit-bundle";
import type { MadeToOrderPaymentType } from "./made-to-order-flow";
import type { MadeToOrderOptions } from "./made-to-order-options";
import { newYearAutomaticDiscounts } from "./new-year-automatic-offers";
import { reservePromoCode } from "./promo-codes";

export interface OrderLineInput {
  productSlug: string;
  ozonSku: number;
  name: string;
  price: number;
  quantity: number;
}

export interface CreateProductOrderInput {
  userId?: string;
  attribution?: CampaignAttribution | null;
  visitor?: VisitorInfo | null;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  /** Комментарий покупателя к заказу — попадает в customerNotes. */
  comment?: string;
  /** Набор в подарок: доступ к мастер-классу выдаётся кодом, а не письмом. */
  gift?: boolean;
  kitAccessMode?: "single_lesson" | "separate_gifts";
  items: OrderLineInput[];
  delivery: DeliverySelection;
  /** Выбранный пункт выдачи — чтобы мастер видел его адрес, а не только id. */
  pickupPoint?: PickupPoint | null;
  /** Подпись пункта от покупателя — если Ozon не отдал адрес, мастеру нужен хоть какой-то. */
  pointLabel?: string;
  /**
   * Расчёт Ozon. null — Ozon не ответил: заказ принимается с ручной доставкой,
   * бесплатной для покупателя, отправление мастер создаст сама.
   */
  checkout: DeliveryCheckoutResponse | null;
}

export interface MadeToOrderLineInput {
  productSlug: string;
  name: string;
  price: number;
  quantity: number;
  options: MadeToOrderOptions;
}

export interface CreateMadeToOrderOrderInput {
  userId?: string;
  attribution?: CampaignAttribution | null;
  visitor?: VisitorInfo | null;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  /** Где покупателю удобнее ответить; null — старая вкладка без выбора. */
  preferredContactChannel?: (typeof productOrders.$inferInsert)["preferredContactChannel"];
  /** Ник в Telegram; для остальных каналов не сохраняется. */
  contactMessenger?: string | null;
  customerNotes?: string;
  /** null — пункт покупатель выберет на странице заказа перед предоплатой. */
  deliveryPointId: string | null;
  /** Адрес пункта; null — Ozon сейчас не ответил, заявку всё равно принимаем. */
  pickupPoint: PickupPoint | null;
  items: MadeToOrderLineInput[];
}

/** Адрес пункта выдачи для заказа: его показываем покупателю и мастеру. */
function pickupPointAddress(point: PickupPoint | null | undefined) {
  return point
    ? {
        address: point.address,
        title: point.title,
        locality: point.locality,
        kind: point.kind,
        lat: point.latitude,
        lng: point.longitude,
      }
    : null;
}

function assertValidOrderTotal(amountTotal: number) {
  if (
    !Number.isSafeInteger(amountTotal) ||
    amountTotal <= 0 ||
    amountTotal > 2_147_483_647
  ) {
    throw new Error("invalid_product_order_total");
  }
}

/**
 * Заявка на изделия под заказ: без оплаты. Цены из каталога — стартовые,
 * мастер согласует с покупателем итог и выставляет предоплату. Покупатель
 * выбирает пункт выдачи перед предоплатой, а расчёт Ozon — когда изделие готово.
 */
export async function createMadeToOrderOrder(
  input: CreateMadeToOrderOrderInput,
): Promise<{ id: string; number: number; amountTotal: number }> {
  const orderId = randomUUID();
  const amountProducts = input.items.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0,
  );
  assertValidOrderTotal(amountProducts);

  const [created] = await db
    .insert(productOrders)
    .values({
      id: orderId,
      kind: "made_to_order",
      userId: input.userId ?? null,
      attribution: input.attribution ?? null,
      visitor: input.visitor ?? null,
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      contactEmail: input.contactEmail ?? null,
      preferredContactChannel: input.preferredContactChannel ?? null,
      contactMessenger: input.contactMessenger ?? null,
      status: "requested",
      requestedAt: new Date(),
      amountProducts,
      amountDelivery: 0,
      amountTotal: amountProducts,
      currency: "RUB",
      // Без пункта — «manual», пока покупатель не выберет его на странице заказа
      deliveryMethod: input.deliveryPointId ? "pickup" : "manual",
      deliveryPointId: input.deliveryPointId,
      deliveryAddress: pickupPointAddress(input.pickupPoint),
      customerNotes: input.customerNotes || null,
    })
    .returning({ number: productOrders.number });
  if (!created) throw new Error("product_order_not_created");

  const workshopLinks = await db
    .select({ slug: products.slug, workshopSlug: products.workshopSlug })
    .from(products)
    .where(
      inArray(
        products.slug,
        input.items.map((item) => item.productSlug),
      ),
    );
  const workshopByProduct = new Map(
    workshopLinks.map((p) => [p.slug, p.workshopSlug]),
  );
  await db.insert(productOrderItems).values(
    input.items.map((item) => ({
      id: randomUUID(),
      orderId,
      productSlug: item.productSlug,
      workshopSlug: workshopByProduct.get(item.productSlug) ?? null,
      workshopLinkCaptured: true,
      ozonSku: null,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      options: item.options,
    })),
  );

  return { id: orderId, number: created.number, amountTotal: amountProducts };
}

export class InstantOrderTotalChangedError extends Error {}

export interface CreateInstantMadeToOrderOrderInput {
  expectedTotalKopecks: number;
  userId?: string;
  attribution?: CampaignAttribution | null;
  visitor?: VisitorInfo | null;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  comment?: string;
  promoCode?: string;
  items: MadeToOrderLineInput[];
  deliveryPointId: string;
  pickupPoint: PickupPoint | null;
  /** Адрес пункта как его видел покупатель — запасной вариант, если каталог точек не ответил. */
  pointLabel?: string;
  /** Стоимость доставки, которую увидел и оплатит покупатель, копейки. */
  amountDelivery: number;
  parcel: MadeToOrderParcel;
  /** true — Ozon не ответил, и цена временная; разницу мастер увидит при отправке. */
  priceFallback?: boolean;
  leadTime: string;
}

/** Сколько времени ссылка на полную оплату остаётся актуальной. */
const INSTANT_PAYMENT_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

// Neon HTTP не поддерживает интерактивные транзакции.
let instantOrdersDb: ReturnType<typeof createDatabase> | undefined;

/**
 * Заказ изделий, которые производятся после мгновенной полной оплаты. Используем
 * существующую механику made_to_order, но предоплата равна всей сумме: после
 * webhook заказ уходит в производство, а доплаты больше нет. Пункт и посылка
 * известны сразу, поэтому отправление Ozon можно будет создать, как только
 * изделия готовы.
 */
export async function createInstantMadeToOrderOrder(
  input: CreateInstantMadeToOrderOrderInput,
): Promise<{ id: string; number: number; amountTotal: number }> {
  const orderId = randomUUID();
  const amountProducts = input.items.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0,
  );
  const now = new Date();

  instantOrdersDb ??= createDatabase("node");
  return instantOrdersDb.transaction(async (tx) => {
    const automaticDiscount = newYearAutomaticDiscounts(
      input.items,
    ).totalKopecks;
    const promoBaseKopecks = amountProducts - automaticDiscount;
    let amountDiscount = automaticDiscount;
    let promoCode: string | null = null;
    let promoCodeId: string | null = null;
    if (input.promoCode) {
      const reserved = await reservePromoCode(
        tx,
        input.promoCode,
        promoBaseKopecks,
      );
      amountDiscount += reserved.discountKopecks;
      promoCode = reserved.promo.code;
      promoCodeId = reserved.promo.id;
    }
    const amountTotal = amountProducts - amountDiscount + input.amountDelivery;
    if (amountTotal !== input.expectedTotalKopecks) {
      throw new InstantOrderTotalChangedError();
    }
    assertValidOrderTotal(amountTotal);

    const [created] = await tx
      .insert(productOrders)
      .values({
        id: orderId,
        kind: "made_to_order",
        userId: input.userId ?? null,
        attribution: input.attribution ?? null,
        visitor: input.visitor ?? null,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail ?? null,
        status: "awaiting_deposit",
        amountProducts,
        amountDiscount,
        amountDelivery: input.amountDelivery,
        amountTotal,
        currency: "RUB",
        promoCode,
        promoCodeId,
        deliveryMethod: "pickup",
        deliveryPointId: input.deliveryPointId,
        deliveryAddress:
          pickupPointAddress(input.pickupPoint) ??
          (input.pointLabel ? { address: input.pointLabel } : null),
        customerNotes: input.comment || null,
        depositAmount: amountTotal,
        leadTime: input.leadTime,
        approvedAt: now,
        paymentDueAt: new Date(now.getTime() + INSTANT_PAYMENT_WINDOW_MS),
        checkoutSnapshot: {
          parcel: input.parcel,
          priceKopecks: input.amountDelivery,
          ...(input.priceFallback ? { priceFallback: true } : {}),
        },
      })
      .returning({ number: productOrders.number });
    if (!created) throw new Error("product_order_not_created");

    const workshopLinks = await tx
      .select({ slug: products.slug, workshopSlug: products.workshopSlug })
      .from(products)
      .where(
        inArray(
          products.slug,
          input.items.map((item) => item.productSlug),
        ),
      );
    const workshopByProduct = new Map(
      workshopLinks.map((p) => [p.slug, p.workshopSlug]),
    );
    await tx.insert(productOrderItems).values(
      input.items.map((item) => ({
        id: randomUUID(),
        orderId,
        productSlug: item.productSlug,
        workshopSlug: workshopByProduct.get(item.productSlug) ?? null,
        workshopLinkCaptured: true,
        ozonSku: null,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        options: item.options,
      })),
    );

    return { id: orderId, number: created.number, amountTotal };
  });
}

/** Создаёт заказ на товары в статусе pending вместе с его позициями. */
export async function createProductOrder(
  input: CreateProductOrderInput,
): Promise<{ id: string; number: number; amountTotal: number }> {
  const orderId = randomUUID();
  const amountProducts = input.items.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0,
  );
  const amountDelivery = input.checkout?.deliveryPriceKopecks ?? 0;
  const amountTotal = amountProducts + amountDelivery;
  assertValidOrderTotal(amountTotal);

  const workshopLinks = await db
    .select({ slug: products.slug, workshopSlug: workshops.slug })
    .from(products)
    .leftJoin(workshops, eq(workshops.slug, products.workshopSlug))
    .where(
      inArray(
        products.slug,
        input.items.map((item) => item.productSlug),
      ),
    );
  const workshopByProduct = new Map(
    workshopLinks.map((p) => [p.slug, p.workshopSlug]),
  );
  const unlinkedKits = input.items
    .map(({ productSlug }) => productSlug)
    .filter(
      (slug) =>
        (input.kitAccessMode || isElkaKitSlug(slug)) &&
        !workshopByProduct.get(slug),
    );
  if (unlinkedKits.length > 0) {
    throw new CatalogItemsUnavailableError(unlinkedKits);
  }

  const [created] = await db
    .insert(productOrders)
    .values({
      id: orderId,
      userId: input.userId ?? null,
      attribution: input.attribution ?? null,
      visitor: input.visitor ?? null,
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      contactEmail: input.contactEmail ?? null,
      status: "pending",
      amountProducts,
      amountDelivery,
      amountTotal,
      currency: "RUB",
      customerNotes: input.comment || null,
      gift: input.gift ?? false,
      kitAccessMode: input.kitAccessMode ?? null,
      // Без расчёта Ozon отправление создаётся вручную — заказ «manual»,
      // но пункт, который выбрал покупатель, сохраняем
      deliveryMethod: input.checkout ? input.delivery.method : "manual",
      deliveryPointId:
        input.delivery.method === "pickup" ? input.delivery.pointId : null,
      deliveryAddress:
        input.delivery.method === "courier"
          ? {
              address: input.delivery.address,
              lat: input.delivery.latitude,
              lng: input.delivery.longitude,
            }
          : (pickupPointAddress(input.pickupPoint) ??
            (input.pointLabel ? { address: input.pointLabel } : null)),
      checkoutSnapshot: input.checkout,
    })
    .returning({ number: productOrders.number });
  if (!created) throw new Error("product_order_not_created");

  await db.insert(productOrderItems).values(
    input.items.map((item) => ({
      id: randomUUID(),
      orderId,
      productSlug: item.productSlug,
      workshopSlug: workshopByProduct.get(item.productSlug) ?? null,
      workshopLinkCaptured: true,
      ozonSku: item.ozonSku,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
    })),
  );

  return { id: orderId, number: created.number, amountTotal };
}

export async function attachPaymentId(
  orderId: string,
  paymentId: string,
): Promise<void> {
  await db
    .update(productOrders)
    .set({ paymentId })
    .where(eq(productOrders.id, orderId));
}

export async function countKitGiftCodes(orderNumber: number): Promise<number> {
  return db.$count(
    workshopAccessCodes,
    and(
      eq(workshopAccessCodes.channel, "kit"),
      eq(workshopAccessCodes.note, kitCodeNote(orderNumber)),
    ),
  );
}

export async function getProductOrderById(orderId: string) {
  const rows = await db
    .select()
    .from(productOrders)
    .where(eq(productOrders.id, orderId))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Куда писать покупателю: email из заказа, а если его не оставили —
 * email аккаунта, из которого оформлен заказ.
 */
export async function getProductOrderCustomerEmail(order: {
  contactEmail: string | null;
  userId: string | null;
}): Promise<string | null> {
  if (order.contactEmail) return order.contactEmail;
  if (!order.userId) return null;
  const rows = await db
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, order.userId))
    .limit(1);
  return rows[0]?.email ?? null;
}

/**
 * Обложки товаров по slug — для писем покупателю. Позиция хранит снапшот
 * названия и цены, а товар мог исчезнуть из каталога: тогда его нет в словаре.
 */
export async function getProductCoverImages(
  slugs: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(slugs)];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ slug: products.slug, images: products.images })
    .from(products)
    .where(inArray(products.slug, unique));
  return new Map(
    rows.flatMap((row) => (row.images[0] ? [[row.slug, row.images[0]]] : [])),
  );
}

export async function getProductOrderItems(orderId: string) {
  return db
    .select()
    .from(productOrderItems)
    .where(eq(productOrderItems.orderId, orderId));
}

/**
 * Идемпотентно помечает заказ готовых изделий оплаченным и списывает проданное
 * с остатка. Возвращает true, если статус реально сменился. Списание идёт
 * только при смене статуса, поэтому повторный webhook остаток не трогает.
 * Заказы под заказ оплачиваются по этапам — см. applyMadeToOrderPayment.
 */
export async function markProductOrderPaid(orderId: string): Promise<boolean> {
  const result = await db
    .update(productOrders)
    .set({ status: "paid", paidAt: new Date() })
    .where(
      and(
        eq(productOrders.id, orderId),
        eq(productOrders.kind, "stock"),
        eq(productOrders.status, "pending"),
      ),
    )
    .returning({ id: productOrders.id });
  if (result.length === 0) return false;

  const items = await getProductOrderItems(orderId);
  for (const item of items) {
    // Не уходим ниже нуля, если два заказа на последнюю штуку оплатили одновременно
    await db
      .update(products)
      .set({
        stockAvailable: sql`greatest(${products.stockAvailable} - ${item.quantity}, 0)`,
      })
      .where(eq(products.slug, item.productSlug));
  }
  return true;
}

export async function markProductOrderCanceled(orderId: string): Promise<void> {
  await db
    .update(productOrders)
    .set({ status: "canceled" })
    .where(
      and(eq(productOrders.id, orderId), eq(productOrders.status, "pending")),
    );
}

/** Claims unfinished Ozon shipment creation for one webhook worker. */
export async function claimProductOrderShipment(
  orderId: string,
): Promise<string | null> {
  const attemptId = randomUUID();
  const now = new Date();
  const staleBefore = new Date(now.getTime() - 15 * 60_000);
  const result = await db
    .update(productOrders)
    .set({
      status: "paid",
      ozonShipmentStatus: "creating",
      ozonShipmentAttemptId: attemptId,
      ozonShipmentAttemptedAt: now,
    })
    .where(
      and(
        eq(productOrders.id, orderId),
        inArray(productOrders.status, ["paid", "ozon_order_failed"]),
        isNull(productOrders.ozonOrderId),
        or(
          inArray(productOrders.ozonShipmentStatus, ["pending", "failed"]),
          and(
            eq(productOrders.ozonShipmentStatus, "creating"),
            lt(productOrders.ozonShipmentAttemptedAt, staleBefore),
          ),
        ),
      ),
    )
    .returning({ id: productOrders.id });
  return result.length > 0 ? attemptId : null;
}

/**
 * То же для изделия под заказ: оплачено полностью и доставка посчитана через
 * Ozon. Заказ с ручной доставкой (без расчёта) сюда не попадает.
 */
export async function claimMadeToOrderShipment(
  orderId: string,
): Promise<string | null> {
  const attemptId = randomUUID();
  const now = new Date();
  const staleBefore = new Date(now.getTime() - 15 * 60_000);
  const result = await db
    .update(productOrders)
    .set({
      status: "ready_to_ship",
      ozonShipmentStatus: "creating",
      ozonShipmentAttemptId: attemptId,
      ozonShipmentAttemptedAt: now,
    })
    .where(
      and(
        eq(productOrders.id, orderId),
        eq(productOrders.kind, "made_to_order"),
        inArray(productOrders.status, ["ready_to_ship", "ozon_order_failed"]),
        isNull(productOrders.ozonOrderId),
        isNotNull(productOrders.checkoutSnapshot),
        or(
          inArray(productOrders.ozonShipmentStatus, ["pending", "failed"]),
          and(
            eq(productOrders.ozonShipmentStatus, "creating"),
            lt(productOrders.ozonShipmentAttemptedAt, staleBefore),
          ),
        ),
      ),
    )
    .returning({ id: productOrders.id });
  return result.length > 0 ? attemptId : null;
}

/**
 * Отправление заказа под заказ создано. Номер покупатель видит как номер
 * отправления: статусы такой посылки Seller API не отдаёт.
 */
export async function attachMadeToOrderShipment(
  orderId: string,
  attemptId: string,
  ozonOrderId: string,
  postingNumbers: string[],
): Promise<void> {
  await db
    .update(productOrders)
    .set({
      ozonOrderId,
      ozonPostingNumbers: postingNumbers,
      trackingNumber: postingNumbers.join(", ") || ozonOrderId,
      ozonShipmentStatus: "created",
      status: "fulfilling",
    })
    .where(
      and(
        eq(productOrders.id, orderId),
        // Отменённый заказ в сборку не возвращаем, даже если отправление
        // успело создаться
        eq(productOrders.status, "ready_to_ship"),
        eq(productOrders.ozonShipmentStatus, "creating"),
        eq(productOrders.ozonShipmentAttemptId, attemptId),
      ),
    );
}

/** Записывает результат успешного v2/order/create и переводит заказ в сборку. */
export async function attachOzonOrder(
  orderId: string,
  attemptId: string,
  ozonOrderId: string,
  postingNumbers: string[],
): Promise<void> {
  await db
    .update(productOrders)
    .set({
      ozonOrderId,
      ozonPostingNumbers: postingNumbers,
      ozonShipmentStatus: "created",
      status: "fulfilling",
    })
    .where(
      and(
        eq(productOrders.id, orderId),
        eq(productOrders.ozonShipmentStatus, "creating"),
        eq(productOrders.ozonShipmentAttemptId, attemptId),
      ),
    );
}

/**
 * Заказ под заказ создан в Ozon, но не подтверждён к отгрузке (например, не
 * хватило баланса кабинета). Запоминаем номера: из-за них повтор не найдёт
 * свободного заказа и не создаст второй в Ozon. Подтверждает мастер в кабинете
 * Ozon Доставки. Номер отправления покупателю не показываем — оно ещё не едет.
 *
 * Уведомление об оплате доплаты, которое могло уйти раньше, когда о заказе
 * ничего не знали, снова становится неотправленным — в той же транзакции, что
 * и номера: иначе сбой между ними оставил бы заказ с номерами, о котором
 * мастер уже не узнает (повтор webhook не найдёт, что отправлять).
 */
export async function markMadeToOrderShipmentUnapproved(
  orderId: string,
  attemptId: string,
  ozonOrderId: string,
  postingNumbers: string[],
  balancePaymentId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const marked = await tx
      .update(productOrders)
      .set({
        ozonOrderId,
        ozonPostingNumbers: postingNumbers,
        status: "ozon_order_failed",
        ozonShipmentStatus: "failed",
      })
      .where(
        and(
          eq(productOrders.id, orderId),
          eq(productOrders.ozonShipmentStatus, "creating"),
          eq(productOrders.ozonShipmentAttemptId, attemptId),
        ),
      )
      .returning({ id: productOrders.id });
    if (marked.length === 0) return;
    await tx
      .update(productOrderPayments)
      .set({ staffNotifiedAt: null })
      .where(eq(productOrderPayments.id, balancePaymentId));
  });
}

/** Помечает заказ как требующий ручной обработки — оплата прошла, но заказ в Ozon не создался. */
export async function markProductOrderOzonFailed(
  orderId: string,
  attemptId: string,
): Promise<void> {
  await db
    .update(productOrders)
    .set({ status: "ozon_order_failed", ozonShipmentStatus: "failed" })
    .where(
      and(
        eq(productOrders.id, orderId),
        eq(productOrders.ozonShipmentStatus, "creating"),
        eq(productOrders.ozonShipmentAttemptId, attemptId),
      ),
    );
}

export type TrackedDeliveryOrderStatus =
  | "fulfilling"
  | "shipped"
  | "ready_for_pickup";
export type TrackedDeliveryTargetStatus =
  | "shipped"
  | "ready_for_pickup"
  | "delivered";

/**
 * Заказы, чьи отправления уже созданы в Ozon и ещё не дошли до покупателя.
 * Витрина сама опрашивает оба API Ozon: push-уведомлений о статусах там нет.
 * Заказы без ключей нужного API отсекаются до лимита, а первыми идут давно не
 * проверенные: каждый прогон берёт следующую порцию, и новые заказы не ждут,
 * пока старые доберутся до покупателя.
 */
export async function listOzonDeliveryTrackingOrders(
  apis: { seller: boolean; business: boolean },
  limit = 100,
) {
  const kinds = [
    ...(apis.seller ? (["stock"] as const) : []),
    ...(apis.business ? (["made_to_order"] as const) : []),
  ];
  if (kinds.length === 0) return [];
  return db
    .select({
      id: productOrders.id,
      number: productOrders.number,
      kind: productOrders.kind,
      status: productOrders.status,
      ozonPostingNumbers: productOrders.ozonPostingNumbers,
      checkoutSnapshot: productOrders.checkoutSnapshot,
    })
    .from(productOrders)
    .where(
      and(
        inArray(productOrders.kind, kinds),
        inArray(productOrders.status, [
          "fulfilling",
          "shipped",
          "ready_for_pickup",
        ]),
        isNotNull(productOrders.ozonPostingNumbers),
        sql`cardinality(${productOrders.ozonPostingNumbers}) > 0`,
      ),
    )
    .orderBy(
      sql`${productOrders.ozonStatusCheckedAt} asc nulls first`,
      asc(productOrders.createdAt),
    )
    .limit(limit);
}

/** Опрос дошёл до заказа: следующий прогон начнёт с других. */
export async function markOzonDeliveryStatusChecked(
  orderId: string,
): Promise<void> {
  await db
    .update(productOrders)
    .set({ ozonStatusCheckedAt: new Date() })
    .where(eq(productOrders.id, orderId));
}

/**
 * Переводит заказ в следующий статус доставки только из того состояния,
 * которое прочитали перед запросом к Ozon. Ручная правка мастера или отмена
 * между чтением и записью не затирается.
 */
export async function moveProductOrderDeliveryStatus(
  orderId: string,
  fromStatus: TrackedDeliveryOrderStatus,
  toStatus: TrackedDeliveryTargetStatus,
): Promise<boolean> {
  const updated = await db
    .update(productOrders)
    .set({ status: toStatus })
    .where(
      and(eq(productOrders.id, orderId), eq(productOrders.status, fromStatus)),
    )
    .returning({ id: productOrders.id });
  return updated.length > 0;
}

export async function listUserProductOrders(userId: string) {
  return db
    .select()
    .from(productOrders)
    .where(eq(productOrders.userId, userId));
}

/**
 * Покупатель дополняет детали, пока мастер не одобрил заявку: после одобрения
 * цена и сроки зафиксированы, и менять что-то можно только через мастера.
 */
const DETAILS_EDITABLE_STATUSES = ["requested"] as const;

/** Посылка заказа под заказ и расчёт доставки Ozon: посылку отправим после доплаты. */
export interface MadeToOrderDeliverySnapshot {
  parcel: MadeToOrderParcel;
  /** Доставка со страховкой, копейки; null — покупатель ещё не выбрал пункт. */
  priceKopecks: number | null;
  /**
   * Цена — заглушка на время сбоя Ozon. Пока покупатель не оплатил, воркер
   * заменит её реальной (jobs.madeToOrder.sweep); после оплаты разницу с
   * реальной ценой сообщит уведомление мастеру.
   */
  priceFallback?: boolean;
}

/**
 * Пункт выбирают при доплате, пока мастер указала посылку для Ozon, а
 * покупатель ещё не заплатил: сайт считает доставку до выбранного пункта.
 * Заказ с ручной доставкой (посылки нет) пункта не просит.
 */
export function isDeliveryPointEditable(
  order: Pick<
    typeof productOrders.$inferSelect,
    "kind" | "status" | "checkoutSnapshot"
  >,
): boolean {
  return (
    order.kind === "made_to_order" &&
    order.status === "awaiting_balance" &&
    Boolean(
      (order.checkoutSnapshot as MadeToOrderDeliverySnapshot | null)?.parcel,
    )
  );
}

/**
 * Покупатель выбрал пункт, и Ozon посчитал доставку до него: пункт и цена
 * ложатся в заказ вместе, и доставка входит в доплату. Пишет, только пока заказ
 * ждёт доплату по той же посылке: если он уже оплачен или изменился, возвращает
 * false и ничего не меняет. `priceFallback` — цена не от Ozon, а заглушка на
 * время сбоя: воркер заменит её реальной.
 */
export async function saveMadeToOrderDeliveryPrice(
  orderId: string,
  pointId: string,
  point: PickupPoint | null,
  priceKopecks: number,
  priceFallback = false,
): Promise<boolean> {
  // Одна запись без предварительного чтения: между чтением и записью мастер
  // успела бы перейти на ручную доставку (она стирает снимок), а чужое
  // прочитанное значение затёрло бы её стоимость и вернуло отправление в Ozon.
  // Итог и снимок считает сама база от тех значений, что лежат в строке сейчас.
  const saved = await db
    .update(productOrders)
    .set({
      deliveryMethod: "pickup",
      deliveryPointId: pointId,
      deliveryAddress: pickupPointAddress(point),
      amountDelivery: priceKopecks,
      amountTotal: sql`${productOrders.amountProducts} + ${priceKopecks}::int`,
      checkoutSnapshot: sql`jsonb_set(jsonb_set(${productOrders.checkoutSnapshot}, '{priceKopecks}', to_jsonb(${priceKopecks}::int)), '{priceFallback}', to_jsonb(${priceFallback}::boolean))`,
    })
    .where(
      and(
        eq(productOrders.id, orderId),
        eq(productOrders.kind, "made_to_order"),
        eq(productOrders.status, "awaiting_balance"),
        // Есть посылка для Ozon: у ручной доплаты снимка нет
        sql`${productOrders.checkoutSnapshot} -> 'parcel' is not null`,
      ),
    )
    .returning({ id: productOrders.id });
  return saved.length > 0;
}

/**
 * Воркер заменил цену-заглушку реальной (или снял заглушку с контроля):
 * меняет только цену в заказе, пункт и адрес не трогает — их выбрал
 * покупатель. Тоже только до оплаты: с уже оплаченной доплатой разницу
 * решает мастер, а не фоновое задание.
 *
 * Запись связана с прочитанным состоянием: правится только строка с тем же
 * пунктом, что был перед запросом к Ozon, и только пока она ещё держит
 * заглушку. Сменил покупатель пункт или расчёт уже не заглушка — запись
 * молча пропускается, чтобы чужой результат не затёр свежую цену.
 */
export async function replaceMadeToOrderDeliveryPrice(
  orderId: string,
  expectedPointId: string,
  priceKopecks: number,
  priceFallback: boolean,
): Promise<boolean> {
  const saved = await db
    .update(productOrders)
    .set({
      amountDelivery: priceKopecks,
      amountTotal: sql`${productOrders.amountProducts} + ${priceKopecks}::int`,
      checkoutSnapshot: sql`jsonb_set(jsonb_set(${productOrders.checkoutSnapshot}, '{priceKopecks}', to_jsonb(${priceKopecks}::int)), '{priceFallback}', to_jsonb(${priceFallback}::boolean))`,
    })
    .where(
      and(
        eq(productOrders.id, orderId),
        eq(productOrders.kind, "made_to_order"),
        eq(productOrders.status, "awaiting_balance"),
        // Цену считали для этого пункта; сменил покупатель — не трогаем
        eq(productOrders.deliveryPointId, expectedPointId),
        sql`${productOrders.checkoutSnapshot} -> 'parcel' is not null`,
        // Только заглушки: реальную цену покупателя не перезаписываем
        sql`${productOrders.checkoutSnapshot} -> 'priceFallback' = to_jsonb(true)`,
      ),
    )
    .returning({ id: productOrders.id });
  return saved.length > 0;
}

/** Заказы под заказ с ценой-заглушкой: воркер заменит её реальной, пока доплата не оплачена. */
export async function listMadeToOrderFallbackPrices() {
  return db
    .select({
      id: productOrders.id,
      number: productOrders.number,
      contactPhone: productOrders.contactPhone,
      deliveryPointId: productOrders.deliveryPointId,
      amountProducts: productOrders.amountProducts,
      amountDelivery: productOrders.amountDelivery,
      checkoutSnapshot: productOrders.checkoutSnapshot,
    })
    .from(productOrders)
    .where(
      and(
        eq(productOrders.kind, "made_to_order"),
        eq(productOrders.status, "awaiting_balance"),
        isNotNull(productOrders.deliveryPointId),
        sql`${productOrders.checkoutSnapshot} -> 'parcel' is not null`,
        sql`${productOrders.checkoutSnapshot} -> 'priceFallback' = to_jsonb(true)`,
      ),
    );
}

/**
 * Оплаченные заказы под заказ, чьё отправление в Ozon создать не удалось:
 * вебхук не смог — воркер повторит, когда Ozon оживёт. Отправление с
 * номерами (создано, но не подтверждено) сюда не попадает: его подтверждает
 * мастер в кабинете Ozon.
 */
export async function listMadeToOrderStuckShipments() {
  return db
    .select({ id: productOrders.id })
    .from(productOrders)
    .where(
      and(
        eq(productOrders.kind, "made_to_order"),
        inArray(productOrders.status, ["ready_to_ship", "ozon_order_failed"]),
        isNull(productOrders.ozonOrderId),
        isNotNull(productOrders.deliveryPointId),
        sql`${productOrders.checkoutSnapshot} -> 'parcel' is not null`,
      ),
    );
}

export interface MadeToOrderDetailsInput {
  /** Мерки и комментарий по позициям заказа; позиции не из заказа пропускаются. */
  items: {
    id: string;
    measurements: { label: string; value: string }[];
    comment?: string;
  }[];
  customerNotes?: string;
}

/**
 * Покупатель дополняет заявку под заказ: мерки и пожелания.
 * Размер и цвет выбраны в заявке и здесь не меняются — их правит мастер по
 * согласованию. Возвращает false, если заказ уже нельзя дополнять.
 */
export async function updateMadeToOrderDetails(
  orderId: string,
  input: MadeToOrderDetailsInput,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(productOrders)
      .set({
        ...(input.customerNotes !== undefined && {
          customerNotes: input.customerNotes || null,
        }),
      })
      .where(
        and(
          eq(productOrders.id, orderId),
          eq(productOrders.kind, "made_to_order"),
          inArray(productOrders.status, [...DETAILS_EDITABLE_STATUSES]),
        ),
      )
      .returning({ id: productOrders.id });
    if (updated.length === 0) return false;

    const existing = new Map(
      (
        await tx
          .select()
          .from(productOrderItems)
          .where(eq(productOrderItems.orderId, orderId))
      ).map((item) => [item.id, item]),
    );
    for (const entry of input.items) {
      const item = existing.get(entry.id);
      if (!item?.options) continue;
      await tx
        .update(productOrderItems)
        .set({
          options: {
            ...item.options,
            measurements: entry.measurements,
            comment: entry.comment || undefined,
          },
        })
        .where(eq(productOrderItems.id, item.id));
    }
    return true;
  });
}

/**
 * Занимает право отправить мастеру уведомление о заказе — оплаченном или новой
 * заявке под заказ: ровно один обработчик получит true. Если отправка не
 * удалась, право возвращается — следующая попытка отправит ещё раз.
 */
export async function claimStaffNotification(
  orderId: string,
): Promise<boolean> {
  const result = await db
    .update(productOrders)
    .set({ staffNotifiedAt: new Date() })
    .where(
      and(eq(productOrders.id, orderId), isNull(productOrders.staffNotifiedAt)),
    )
    .returning({ id: productOrders.id });
  return result.length > 0;
}

export async function releaseStaffNotification(orderId: string): Promise<void> {
  await db
    .update(productOrders)
    .set({ staffNotifiedAt: null })
    .where(eq(productOrders.id, orderId));
}

// ─── Оплата заказа под заказ по этапам ─────────────────────────────────────

/** Неоплаченную ссылку на тот же этап и сумму отдаём повторно, пока она свежая. */
const PAYMENT_LINK_REUSE_MS = 30 * 60_000;

/** Свежий неоплаченный платёж на тот же этап и сумму — чтобы повторное «Оплатить» не плодило платежи. */
export async function findReusableOrderPayment(
  orderId: string,
  type: MadeToOrderPaymentType,
  amount: number,
) {
  const rows = await db
    .select()
    .from(productOrderPayments)
    .where(
      and(
        eq(productOrderPayments.orderId, orderId),
        eq(productOrderPayments.type, type),
        eq(productOrderPayments.amount, amount),
        eq(productOrderPayments.status, "pending"),
        isNotNull(productOrderPayments.confirmationUrl),
        gt(
          productOrderPayments.createdAt,
          new Date(Date.now() - PAYMENT_LINK_REUSE_MS),
        ),
      ),
    )
    .orderBy(desc(productOrderPayments.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Создаёт строку платежа до обращения к YooKassa: её id — ключ идемпотентности. */
export async function createOrderPayment(
  orderId: string,
  type: MadeToOrderPaymentType,
  amount: number,
): Promise<string> {
  const id = randomUUID();
  await db
    .insert(productOrderPayments)
    .values({ id, orderId, type, amount, status: "pending" });
  return id;
}

export async function attachOrderPaymentConfirmation(
  id: string,
  yookassaPaymentId: string,
  confirmationUrl: string,
): Promise<void> {
  await db
    .update(productOrderPayments)
    .set({ yookassaPaymentId, confirmationUrl })
    .where(eq(productOrderPayments.id, id));
}

export async function getOrderPayment(id: string) {
  const rows = await db
    .select()
    .from(productOrderPayments)
    .where(eq(productOrderPayments.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function listOrderPayments(orderId: string) {
  return db
    .select()
    .from(productOrderPayments)
    .where(eq(productOrderPayments.orderId, orderId));
}

export async function markOrderPaymentCanceled(id: string): Promise<void> {
  await db
    .update(productOrderPayments)
    .set({ status: "canceled" })
    .where(
      and(
        eq(productOrderPayments.id, id),
        eq(productOrderPayments.status, "pending"),
      ),
    );
}

/** Отмечает платёж оплаченным; true — только при первой отметке, повторный webhook получит false. */
export async function markOrderPaymentSucceeded(id: string): Promise<boolean> {
  const result = await db
    .update(productOrderPayments)
    .set({ status: "succeeded", paidAt: new Date() })
    .where(
      and(
        eq(productOrderPayments.id, id),
        ne(productOrderPayments.status, "succeeded"),
      ),
    )
    .returning({ id: productOrderPayments.id });
  return result.length > 0;
}

/**
 * Продвигает заказ после оплаченного этапа: предоплата — в изготовление,
 * доплата — к отправке. Сумма должна совпасть с тем, что заказ ждёт сейчас:
 * если мастер успел изменить условия или заказ отменён, возвращает false,
 * и оплату разбирают вручную. Срок оплаты здесь не проверяется — деньги уже
 * пришли, а ссылка была выдана до срока.
 */
export async function applyMadeToOrderPayment(
  orderId: string,
  type: MadeToOrderPaymentType,
  amount: number,
): Promise<boolean> {
  const now = new Date();
  const result =
    type === "deposit"
      ? await db
          .update(productOrders)
          .set({
            status: "in_production",
            depositPaidAt: now,
            paidAt: sql`case
              when ${productOrders.depositAmount} = ${productOrders.amountTotal}
              then ${sql.param(now, productOrders.paidAt)}::timestamp
              else ${productOrders.paidAt}
            end`,
            paymentDueAt: null,
          })
          .where(
            and(
              eq(productOrders.id, orderId),
              eq(productOrders.kind, "made_to_order"),
              eq(productOrders.status, "awaiting_deposit"),
              eq(productOrders.depositAmount, amount),
            ),
          )
          .returning({ id: productOrders.id })
      : await db
          .update(productOrders)
          .set({
            status: "ready_to_ship",
            paidAt: now,
            paymentDueAt: null,
            // Доставкой считаем то, что оплачено: ссылка могла быть создана до
            // смены пункта, и сумма в ней — прежняя. При отправлении Ozon
            // посчитает цену заново и скажет мастеру о разнице. Без смены
            // пункта это те же значения, что и были в заказе
            amountDelivery: sql`${amount}::int - (${productOrders.amountProducts} - ${productOrders.depositAmount})`,
            amountTotal: sql`${productOrders.depositAmount} + ${amount}::int`,
            // У ручной доплаты снимка нет: jsonb_set от NULL остаётся NULL
            checkoutSnapshot: sql`jsonb_set(${productOrders.checkoutSnapshot}, '{priceKopecks}', to_jsonb(${amount}::int - (${productOrders.amountProducts} - ${productOrders.depositAmount})))`,
          })
          .where(
            and(
              eq(productOrders.id, orderId),
              eq(productOrders.kind, "made_to_order"),
              eq(productOrders.status, "awaiting_balance"),
              or(
                // Ровно то, что сейчас просит заказ
                sql`${productOrders.amountTotal} - ${productOrders.depositAmount} = ${amount}`,
                // Доставка Ozon посчитана, а покупатель позже сменил пункт и
                // оплатил прежнюю ссылку: принимаем, если оплата покрывает изделие.
                // Ручную доплату это не касается — у неё сумма должна совпасть
                and(
                  sql`${productOrders.checkoutSnapshot} -> 'parcel' is not null`,
                  sql`${productOrders.checkoutSnapshot} ->> 'priceKopecks' is not null`,
                  sql`${amount}::int >= ${productOrders.amountProducts} - ${productOrders.depositAmount}`,
                ),
              ),
            ),
          )
          .returning({ id: productOrders.id });
  return result.length > 0;
}

/** Право один раз сообщить мастеру об оплате этапа; при сбое отправки его возвращают. */
export async function claimPaymentNotification(id: string): Promise<boolean> {
  const result = await db
    .update(productOrderPayments)
    .set({ staffNotifiedAt: new Date() })
    .where(
      and(
        eq(productOrderPayments.id, id),
        isNull(productOrderPayments.staffNotifiedAt),
      ),
    )
    .returning({ id: productOrderPayments.id });
  return result.length > 0;
}

export async function releasePaymentNotification(id: string): Promise<void> {
  await db
    .update(productOrderPayments)
    .set({ staffNotifiedAt: null })
    .where(eq(productOrderPayments.id, id));
}
