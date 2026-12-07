import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { CampaignAttribution } from "../attribution";
import { user } from "../auth/user";
import { customOrderRequests } from "../custom-order";
import type { VisitorInfo } from "../visitor";
import { promoCodes } from "./promo-codes";

/** Статус заказа на товары (каталог, не мастер-классы). */
export const productOrderStatus = pgEnum("product_order_status", [
  "pending", // создан, ожидает оплаты
  "paid", // оплачен, ждём создания заказа в Ozon Доставка
  "canceled", // отменён/истёк до оплаты
  "refunded", // оплачен, но возвращён
  "ozon_order_failed", // оплата прошла, но v2/order/create не удался — нужна ручная обработка
  "fulfilling", // заказ создан в Ozon Доставка, собирается/готовится к отгрузке
  "shipped", // передан в доставку
  "ready_for_pickup", // прибыл в пункт выдачи и ждёт покупателя
  "delivered", // получен покупателем
  // Под заказ: заявка → согласование с мастером → предоплата → изготовление → доплата → отправка
  "requested", // под заказ: заявка без оплаты, мастер связывается с покупателем
  "in_production", // под заказ: предоплата получена, изделие плетётся
  "ready_to_ship", // под заказ: оплачен полностью, ждёт отправки
  "awaiting_deposit", // под заказ: мастер одобрил и выставил предоплату
  "awaiting_balance", // под заказ: изделие готово, ждём доплату
  "declined", // под заказ: мастер отклонил заявку
]);

/** Этап оплаты заказа под заказ: предоплата при одобрении, доплата перед отправкой. */
export const productOrderPaymentType = pgEnum("product_order_payment_type", [
  "deposit",
  "balance",
]);

/** Где покупателю удобнее ответить мастеру. */
export const productContactChannel = pgEnum("product_contact_channel", [
  "telegram",
  "whatsapp",
  "max",
  "phone", // Старые заказы и вкладки; новая форма предлагает email.
  "email",
]);

export const productDeliveryMethod = pgEnum("product_delivery_method", [
  "pickup",
  "courier",
  "manual", // под заказ: покупатель ещё не выбрал пункт, или мастер отправляет сама
]);

/**
 * Готовое изделие со склада или изделие под заказ (плетётся после предоплаты).
 * Оба отправляет Ozon Доставка, под заказ — запасной ручной путь без Ozon.
 * Один заказ — один вид.
 */
export const productOrderKind = pgEnum("product_order_kind", [
  "stock",
  "made_to_order",
]);

export const kitAccessMode = pgEnum("kit_access_mode", [
  "single_lesson",
  "separate_gifts",
]);

/** Заказ на товары из каталога, оформленный на сайте и доставляемый Ozon Доставка. */
export const productOrders = pgTable(
  "product_orders",
  {
    id: text("id").primaryKey(),
    // Номер, который видят покупатель и мастер: «Заказ №1042».
    // id остаётся ключом в ссылках и платежах.
    number: integer("number")
      .generatedAlwaysAsIdentity({ startWith: 1001 })
      .notNull(),
    kind: productOrderKind("kind").notNull().default("stock"),
    // Гостевой чек-аут допустим — заказ идентифицируется по contactPhone,
    // а не только по аккаунту.
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    contactEmail: text("contact_email"),
    // Под заказ: где покупателю удобнее ответить. null — старые заявки, где
    // выбора не было, и заказы со склада.
    preferredContactChannel: productContactChannel("preferred_contact_channel"),
    // Под заказ: ник в мессенджере, если канал его требует (Telegram).
    contactMessenger: text("contact_messenger"),
    status: productOrderStatus("status").notNull().default("pending"),
    // Суммы в копейках
    amountProducts: integer("amount_products").notNull(),
    // Скидка по промокоду на изделия. amountProducts остаётся ценой до скидки.
    amountDiscount: integer("amount_discount").notNull().default(0),
    amountDelivery: integer("amount_delivery").notNull().default(0),
    amountTotal: integer("amount_total").notNull(),
    currency: text("currency").notNull().default("RUB"),
    // Снимок кода сохраняется, даже если сам промокод позже удалят.
    promoCode: text("promo_code"),
    promoCodeId: text("promo_code_id").references(() => promoCodes.id, {
      onDelete: "set null",
    }),
    // Идентификатор платежа в YooKassa
    paymentId: text("payment_id"),
    deliveryMethod: productDeliveryMethod("delivery_method").notNull(),
    deliveryPointId: text("delivery_point_id"),
    // { address: string; lat: number; lng: number } — для курьерской доставки
    deliveryAddress: jsonb("delivery_address"),
    // Под заказ: посылка и расчёт Delivery API (MadeToOrderDeliverySnapshot).
    // Со склада: точный ответ v2/delivery/checkout — состав/сроки нельзя менять после
    // создания заказа в Ozon, поэтому воспроизводим ровно то, что показали
    // покупателю при оформлении.
    checkoutSnapshot: jsonb("checkout_snapshot"),
    // Под заказ: пожелания покупателя (в заявке и до одобрения).
    customerNotes: text("customer_notes"),
    // Под заказ, старые заявки: куда отправить, свободным текстом. Новые заявки
    // хранят выбранный пункт Ozon в deliveryPointId и deliveryAddress.
    deliveryNote: text("delivery_note"),
    // Под заказ: предоплата в копейках, фиксируется при одобрении;
    // доплата — amountTotal минус предоплата.
    depositAmount: integer("deposit_amount"),
    // Под заказ: срок изготовления, который мастер назвал покупателю.
    leadTime: text("lead_time"),
    // Под заказ: до какого момента ждём текущую оплату (предоплату или доплату).
    paymentDueAt: timestamp("payment_due_at"),
    approvedAt: timestamp("approved_at"),
    // Под заказ: когда пришла заявка (форма или счёт по заявке). Пусто — заказ
    // оформлен сразу (склад или мгновенный под заказ). Не меняется после создания.
    requestedAt: timestamp("requested_at"),
    depositPaidAt: timestamp("deposit_paid_at"),
    // Под заказ: почему мастер отклонил заявку — покупатель видит на странице заказа.
    declineReason: text("decline_reason"),
    // UTM первого и последнего захода до заказа; null — пришли не по метке.
    attribution: jsonb("attribution").$type<CampaignAttribution>(),
    // IP, город, устройство и язык покупателя в момент заказа.
    visitor: jsonb("visitor").$type<VisitorInfo>(),
    // Набор в подарок: доступ к мастер-классу не уходит на почту покупателя,
    // а выдаётся кодом на купоне в коробке — его вводит получатель.
    gift: boolean("gift").notNull().default(false),
    kitAccessMode: kitAccessMode("kit_access_mode"),
    // Внутренняя заметка мастера, покупателю не показывается.
    masterNotes: text("master_notes"),
    // Под заказ: служба и номер отправления, которые мастер вводит при отправке;
    // покупатель видит их на странице заказа.
    trackingNumber: text("tracking_number"),
    // Под заказ: заявка с сайта («Обсудим вашу идею»), по которой мастер
    // выставил счёт из админки.
    requestNumber: integer("request_number").references(
      () => customOrderRequests.number,
      { onDelete: "restrict" },
    ),
    // Когда мастеру ушло уведомление об оплаченном заказе или новой заявке.
    staffNotifiedAt: timestamp("staff_notified_at"),
    // Заполняются после успешного v2/order/create
    ozonOrderId: text("ozon_order_id"),
    ozonPostingNumbers: text("ozon_posting_numbers").array(),
    ozonShipmentStatus: text("ozon_shipment_status")
      .$type<"pending" | "creating" | "failed" | "created">()
      .notNull()
      .default("pending"),
    ozonShipmentAttemptId: text("ozon_shipment_attempt_id"),
    ozonShipmentAttemptedAt: timestamp("ozon_shipment_attempted_at"),
    // Когда опрос Ozon последний раз проверял статус отправлений: опрос идёт
    // от давно не проверенных, чтобы ни один активный заказ не ждал вечно.
    ozonStatusCheckedAt: timestamp("ozon_status_checked_at"),
    createdAt: timestamp("created_at")
      .$defaultFn(() => new Date())
      .notNull(),
    paidAt: timestamp("paid_at"),
  },
  (table) => [
    uniqueIndex("product_orders_number_idx").on(table.number),
    uniqueIndex("product_orders_request_idx").on(table.requestNumber),
    index("product_orders_promo_code_idx").on(table.promoCodeId),
    check(
      "product_orders_discount_range",
      sql`${table.amountDiscount} >= 0 AND ${table.amountDiscount} <= ${table.amountProducts}`,
    ),
  ],
);
