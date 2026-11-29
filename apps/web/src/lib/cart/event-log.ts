import { db, eq } from "@stariva/db";
import {
  CART_EVENT_ACTIONS,
  type CampaignAttribution,
  cartEvents,
  checkoutLeads,
  productOrders,
  type VisitorInfo,
} from "@stariva/db/schema";
import { z } from "zod";
import { entrySchema } from "@/lib/contact-clicks/click-log";
import { phonesMatch } from "@/lib/phone";

// Как MAX_CART_QUANTITY в cart-context: тот модуль клиентский, на сервер его не тянем
const quantity = z.number().int().min(0).max(99);

const lineSchema = z.object({
  productSlug: z.string().min(1).max(256),
  fulfillmentType: z.enum(["stock", "made_to_order"]),
  name: z.string().min(1).max(300),
  price: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  options: z
    .object({ size: z.string().max(60), color: z.string().max(60) })
    .optional(),
});

/** Что присылает браузер (lib/cart/events.ts); лишние поля отбрасываются. */
export const cartEventSchema = z.object({
  cartId: z.string().regex(/^[\w-]{8,64}$/),
  action: z.enum(CART_EVENT_ACTIONS),
  changes: z
    .array(lineSchema.extend({ before: quantity, after: quantity }))
    .max(100),
  items: z
    .array(
      lineSchema.extend({
        image: z.string().max(1000).optional(),
        quantity: quantity.min(1),
      }),
    )
    .max(100),
  orderId: z.string().min(1).max(100).optional(),
  // Битый заход не повод терять событие: просто без него
  entry: entrySchema.optional().catch(undefined),
});

export type CartEventInput = z.infer<typeof cartEventSchema>;

/**
 * Пишет изменение корзины в журнал. Заказ привязывает, только если он есть
 * в базе. Не бросает исключений: журнал — для админки, покупателю он не нужен.
 */
export async function recordCartEvent(
  event: CartEventInput,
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
    let order:
      | { id: string; userId: string | null; contactPhone: string }
      | undefined;
    if (event.orderId) {
      [order] = await db
        .select({
          id: productOrders.id,
          userId: productOrders.userId,
          contactPhone: productOrders.contactPhone,
        })
        .from(productOrders)
        .where(eq(productOrders.id, event.orderId))
        .limit(1);
    }
    const orderId = order?.id ?? null;
    await db.insert(cartEvents).values({
      id: crypto.randomUUID(),
      cartId: event.cartId,
      userId,
      action: event.action,
      changes: event.changes,
      items: event.items,
      orderId,
      ip: visitor.ip,
      visitor,
      entry: event.entry ?? null,
      attribution,
    });
    // Черновик чекаута этого браузера сконвертировался в заказ. Привязку
    // ставит только сервер и только к заказу, который совпадает с черновиком
    // по телефону или аккаунту: чужой orderId черновик не закроет.
    if (order) {
      const [lead] = await db
        .select({
          contactPhone: checkoutLeads.contactPhone,
          userId: checkoutLeads.userId,
        })
        .from(checkoutLeads)
        .where(eq(checkoutLeads.cartId, event.cartId))
        .limit(1);
      if (lead && leadMatchesOrder(lead, order)) {
        await db
          .update(checkoutLeads)
          .set({ orderId: order.id, updatedAt: new Date() })
          .where(eq(checkoutLeads.cartId, event.cartId));
      }
    }
  } catch (error) {
    console.error("[cart-events] failed to record event", error);
  }
}

/** Заказ оформлен по этому черновику: тот же телефон или тот же аккаунт. */
export function leadMatchesOrder(
  lead: { contactPhone: string; userId: string | null },
  order: { contactPhone: string; userId: string | null },
): boolean {
  return (
    phonesMatch(lead.contactPhone, order.contactPhone) ||
    (lead.userId !== null && lead.userId === order.userId)
  );
}
