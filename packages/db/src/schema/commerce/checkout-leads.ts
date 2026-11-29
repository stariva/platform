import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { CampaignAttribution } from "../attribution";
import { user } from "../auth/user";
import type { SessionEntry } from "../contact-clicks";
import type { VisitorInfo } from "../visitor";
import type { CartEventItem } from "./cart-events";
import { productOrders } from "./orders";

/** Что покупатель успел выбрать про доставку до того, как бросил оформление. */
export interface CheckoutLeadDelivery {
  method: "pickup" | "courier";
  pointId?: string;
  /** Название и адрес пункта выдачи, как их показали покупателю. */
  pointTitle?: string;
  address?: string;
  /** Стоимость доставки в копейках из последнего расчёта. */
  cost?: number;
}

/**
 * Черновик оформления заказа: контакты и выбор человека, который прошёл шаг
 * «Контакты» на чекауте, но не обязательно дошёл до оплаты. Браузер присылает
 * снимок после каждого шага, строка одна на корзину (cart_id — тот же
 * случайный id браузера, что в журнале корзин и переходах в мессенджеры).
 *
 * Согласие на обработку персональных данных покупатель даёт в форме
 * контактов до первой отправки снимка — без неё шаг не пройти.
 *
 * Конверсия в заказ: orderId ставит сервер по событию order в журнале корзин
 * с тем же cart_id, если заказ совпадает с черновиком по телефону или
 * аккаунту; новый снимок оформления привязку снимает.
 * Контакты и состав пришли от браузера и могли быть подделаны — таблица
 * для ручной работы мастера, не для учёта.
 */
export const checkoutLeads = pgTable(
  "checkout_leads",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    cartId: text("cart_id").notNull(),
    // Если посетитель вошёл в кабинет. Удалили аккаунт — запись обезличена.
    userId: text("user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    contactName: text("contact_name").notNull(),
    contactPhone: text("contact_phone").notNull(),
    contactEmail: text("contact_email"),
    // Пожелания из поля «Комментарий к заказу»
    comment: text("comment"),
    // Состав корзины и цены так, как их видел браузер (цена в копейках)
    items: jsonb("items").$type<CartEventItem[]>().notNull(),
    delivery: jsonb("delivery").$type<CheckoutLeadDelivery>(),
    // Заказ, в который превратилось оформление; null — не дошёл до оплаты
    orderId: text("order_id").references(() => productOrders.id, {
      onDelete: "set null",
    }),
    ip: text("ip"),
    visitor: jsonb("visitor").$type<VisitorInfo>(),
    // С чего начался этот заход (вкладка): метки, yclid, сайт-источник
    entry: jsonb("entry").$type<SessionEntry>(),
    // Первый и последний заход по UTM за 90 дней (cookie stariva_src)
    attribution: jsonb("attribution").$type<CampaignAttribution>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdateFn(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("checkout_leads_cart_idx").on(table.cartId),
    index("checkout_leads_updated_idx").on(table.updatedAt),
    index("checkout_leads_user_id_idx").on(table.userId),
    index("checkout_leads_order_id_idx").on(table.orderId),
  ],
);
