import { db, sql } from "@stariva/db";
import {
  type CampaignAttribution,
  checkoutLeads,
  type VisitorInfo,
} from "@stariva/db/schema";
import { z } from "zod";
import { entrySchema } from "@/lib/contact-clicks/click-log";

// Как MAX_CART_QUANTITY в cart-context: тот модуль клиентский, на сервер его не тянем
const quantity = z.number().int().min(0).max(99);

const lineSchema = z.object({
  productSlug: z.string().min(1).max(256),
  fulfillmentType: z.enum(["stock", "made_to_order"]),
  name: z.string().min(1).max(300),
  image: z.string().max(1000).optional(),
  price: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  quantity: quantity.min(1),
  options: z
    .object({ size: z.string().max(60), color: z.string().max(60) })
    .optional(),
});

/**
 * Что присылает браузер после шагов чекаута (lib/checkout/lead.ts); лишние
 * поля отбрасываются. Снимок каждый раз полный, поэтому строка просто
 * перезаписывается. Контакты без строгих форматов: таблица для ручной
 * работы мастера, и потерять лид из-за валидации хуже, чем сохранить опечатку.
 */
export const checkoutLeadSchema = z.object({
  cartId: z.string().regex(/^[\w-]{8,64}$/),
  contactName: z.string().trim().min(1).max(120),
  contactPhone: z.string().trim().min(3).max(32),
  contactEmail: z.string().trim().max(254).optional(),
  comment: z.string().trim().max(1500).optional(),
  items: z.array(lineSchema).min(1).max(100),
  delivery: z
    .object({
      method: z.enum(["pickup", "courier"]),
      pointId: z.string().max(100).optional(),
      pointTitle: z.string().max(300).optional(),
      address: z.string().max(500).optional(),
      cost: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    })
    .optional(),
  // Битый заход не повод терять лид: просто без него
  entry: entrySchema.optional().catch(undefined),
});

export type CheckoutLeadInput = z.infer<typeof checkoutLeadSchema>;

/**
 * Пишет снимок оформления заказа: одна строка на браузер (cart_id), каждая
 * отправка перезаписывает её целиком и снимает привязку к прошлому заказу —
 * это уже новое оформление; привязку ставит сервер из журнала корзин
 * (recordCartEvent). Незаконченный черновик, записанный из аккаунта,
 * перезаписывает только тот же аккаунт. Не бросает исключений: лид — для админки, покупателю он не нужен.
 */
export async function recordCheckoutLead(
  lead: CheckoutLeadInput,
  {
    userId,
    visitor,
    attribution,
  }: {
    userId: string | null;
    visitor: VisitorInfo;
    attribution: CampaignAttribution | null;
  },
): Promise<void> {
  try {
    await db
      .insert(checkoutLeads)
      .values({
        id: crypto.randomUUID(),
        cartId: lead.cartId,
        userId,
        contactName: lead.contactName,
        contactPhone: lead.contactPhone,
        contactEmail: lead.contactEmail ?? null,
        comment: lead.comment ?? null,
        items: lead.items,
        delivery: lead.delivery ?? null,
        ip: visitor.ip,
        visitor,
        entry: lead.entry ?? null,
        attribution,
      })
      .onConflictDoUpdate({
        target: checkoutLeads.cartId,
        set: {
          userId,
          contactName: lead.contactName,
          contactPhone: lead.contactPhone,
          contactEmail: lead.contactEmail ?? null,
          comment: lead.comment ?? null,
          items: lead.items,
          delivery: lead.delivery ?? null,
          ip: visitor.ip,
          visitor,
          entry: lead.entry ?? null,
          attribution,
          // Снимок приходит только до создания заказа, значит это новая
          // попытка оформления: прошлый заказ не должен скрывать её из
          // фильтра «Оставили контакты»
          orderId: null,
          updatedAt: new Date(),
        },
        // Незаконченный черновик аккаунта перезаписывает только тот же
        // аккаунт; законченный (заказ создан) — уже чей угодно, иначе после
        // выхода из аккаунта новые гостевые оформления этого браузера терялись бы
        setWhere: sql`${checkoutLeads.userId} is null or ${checkoutLeads.userId} = ${userId} or ${checkoutLeads.orderId} is not null`,
      });
  } catch (error) {
    console.error("[checkout-lead] failed to record lead", error);
  }
}
