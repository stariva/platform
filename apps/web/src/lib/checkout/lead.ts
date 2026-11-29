import type { CartItem } from "@/lib/cart/cart-context";
import { cartId, toEventItem } from "@/lib/cart/events";
import { currentEntry } from "@/lib/contact-clicks/entry";

export interface CheckoutLeadContact {
  name: string;
  phone: string;
  email?: string;
  comment?: string;
}

export interface CheckoutLeadDelivery {
  method: "pickup" | "courier";
  pointId?: string;
  pointTitle?: string;
  address?: string;
  /** Стоимость доставки в копейках из последнего расчёта. */
  cost: number;
}

/**
 * Отправляет снимок оформления заказа для админки: мастер работает с теми,
 * кто заполнил контакты, но не дошёл до оплаты. Шлём после каждого шага
 * чекаута целиком — сервер перезаписывает строку корзины. Ничего не ждёт и
 * не бросает: оформление важнее статистики. Согласие на обработку ПДн уже
 * дано в форме контактов — без него сюда не попадают.
 */
export function saveCheckoutLead({
  contact,
  items,
  delivery,
}: {
  contact: CheckoutLeadContact;
  items: CartItem[];
  delivery?: CheckoutLeadDelivery;
}) {
  try {
    if (!items.length) return;
    void fetch("/api/checkout/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cartId: cartId(),
        contactName: contact.name,
        contactPhone: contact.phone,
        ...(contact.email ? { contactEmail: contact.email } : {}),
        ...(contact.comment ? { comment: contact.comment } : {}),
        items: items.map(toEventItem),
        ...(delivery ? { delivery } : {}),
        entry: currentEntry(),
      }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* опционально */
  }
}
