import { db, sql } from "@stariva/db";
import {
  type CampaignAttribution,
  checkoutLeads,
  type VisitorInfo,
} from "@stariva/db/schema";
import {
  type CheckoutLeadInput,
  checkoutLeadInputSchema,
} from "@stariva/web-api/contract";

/** Что присылает браузер после шагов чекаута (lib/checkout/lead.ts). */
export const checkoutLeadSchema = checkoutLeadInputSchema;

export type { CheckoutLeadInput };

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
