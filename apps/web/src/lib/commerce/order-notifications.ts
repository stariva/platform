import type { productOrders } from "@stariva/db/schema";
import { sendOrderStatusEmail } from "@stariva/emails";
import {
  deliverNotification,
  type Notification,
} from "@/lib/custom-order/delivery";
import { notificationConfigured } from "@/lib/custom-order/inbox";
import { staffEmailDelivery } from "@/lib/email/staff-config";
import { telegramStaffConfig } from "@/lib/telegram/staff-config";
import { siteUrl } from "@/lib/workshops/notifications";
import { paymentOutcome } from "./made-to-order-flow";
import {
  formatDetailsUpdatedMessage,
  formatMadeToOrderPaymentMessage,
  formatMadeToOrderRequestMessage,
  formatOzonFailedMessage,
  formatPaidOrderMessage,
  type OrderMessage,
  paymentNoticeId,
} from "./order-message";
import {
  claimPaymentNotification,
  claimStaffNotification,
  countKitGiftCodes,
  getOrderPayment,
  getProductCoverImages,
  getProductOrderById,
  getProductOrderCustomerEmail,
  getProductOrderItems,
  listOrderPayments,
  releasePaymentNotification,
  releaseStaffNotification,
} from "./orders";

type OrderStatus = (typeof productOrders.$inferSelect)["status"];

function send(
  id: string,
  { title, message }: OrderMessage,
  scope: string,
): Promise<boolean> {
  const notification: Notification = {
    id,
    title,
    message,
    emailSubject: `${title} · Stariva`,
    idempotencyScope: scope,
    photoBase64: null,
    photoType: null,
  };
  return deliverNotification(notification, {
    ...telegramStaffConfig(),
    ...staffEmailDelivery(),
  });
}

/**
 * Один раз сообщает мастеру об оплаченном заказе. Если отправка не удалась,
 * бросает ошибку — webhook ответит 500, YooKassa повторит, и мы попробуем снова.
 * Если каналов уведомлений нет вовсе — только громко пишем в лог, иначе
 * YooKassa повторяла бы webhook до бесконечности.
 */
export async function notifyOrderPaid(orderId: string): Promise<void> {
  if (!notificationConfigured()) {
    console.error(
      `[order-notifications] КРИТИЧНО: заказ ${orderId} оплачен, но уведомления мастеру не настроены`,
    );
    return;
  }
  if (!(await claimStaffNotification(orderId))) return;

  try {
    const order = await getProductOrderById(orderId);
    if (!order) return;
    const [items, giftCodeCount] = await Promise.all([
      getProductOrderItems(orderId),
      order.gift ? countKitGiftCodes(order.number) : 0,
    ]);
    const message = formatPaidOrderMessage(order, items, giftCodeCount);
    if (!(await send(orderId, message, "order-paid"))) {
      throw new Error("staff_notification_failed");
    }
  } catch (error) {
    await releaseStaffNotification(orderId);
    throw error;
  }
}

/**
 * Сообщает мастеру о новой заявке под заказ. Заявка уже сохранена, поэтому
 * сбой отправки не ломает ответ покупателю: право на уведомление
 * возвращается, а заявка всё равно видна в админке среди «Требуют действия».
 */
export async function notifyMadeToOrderRequested(
  orderId: string,
): Promise<void> {
  if (!notificationConfigured()) {
    console.error(
      `[order-notifications] Заявка под заказ ${orderId} создана, но уведомления мастеру не настроены`,
    );
    return;
  }
  if (!(await claimStaffNotification(orderId))) return;

  try {
    const order = await getProductOrderById(orderId);
    if (!order) return;
    const message = formatMadeToOrderRequestMessage(
      order,
      await getProductOrderItems(orderId),
    );
    if (!(await send(orderId, message, "order-request"))) {
      throw new Error("staff_notification_failed");
    }
  } catch (error) {
    await releaseStaffNotification(orderId);
    console.error(
      `[order-notifications] Не удалось сообщить о заявке ${orderId}:`,
      error,
    );
  }
}

/**
 * Один раз сообщает мастеру об оплате этапа заказа под заказ — или громко,
 * если оплата не зачлась (двойная, после изменения условий). Как и для
 * оплаченного заказа, при сбое отправки бросает ошибку, чтобы YooKassa повторила webhook.
 */
export async function notifyMadeToOrderPayment(
  paymentId: string,
): Promise<void> {
  if (!notificationConfigured()) {
    console.error(
      `[order-notifications] КРИТИЧНО: платёж ${paymentId} получен, но уведомления мастеру не настроены`,
    );
    return;
  }
  if (!(await claimPaymentNotification(paymentId))) return;

  try {
    const payment = await getOrderPayment(paymentId);
    const order = payment && (await getProductOrderById(payment.orderId));
    if (!payment || !order) return;
    const [payments, items] = await Promise.all([
      listOrderPayments(order.id),
      getProductOrderItems(order.id),
    ]);
    const outcome = paymentOutcome(order, payments, payment);
    const message = formatMadeToOrderPaymentMessage(
      order,
      items,
      payment,
      outcome,
    );
    const id = paymentNoticeId(order, payment, outcome);
    if (!(await send(id, message, "order-payment"))) {
      throw new Error("staff_notification_failed");
    }
  } catch (error) {
    await releasePaymentNotification(paymentId);
    throw error;
  }
}

/**
 * Разовый алерт мастеру, который нужно разобрать руками. Сбой отправки
 * только пишет в лог: алерт сопровождает уже сделанное дело.
 */
export async function notifyStaffAlert(
  id: string,
  message: OrderMessage,
  scope: string,
): Promise<void> {
  try {
    await send(id, message, scope);
  } catch (error) {
    console.error("[order-notifications] Не удалось отправить алерт:", error);
  }
}

/** Оплата прошла, а отправление в Ozon не создалось — нужна ручная обработка. */
export async function notifyOzonOrderFailed(orderId: string): Promise<void> {
  try {
    const order = await getProductOrderById(orderId);
    if (!order) return;
    // Каждая неудачная попытка — отдельное напоминание, поэтому ключ уникален
    await send(
      `${orderId}/${Date.now()}`,
      formatOzonFailedMessage(order),
      "order-ozon-failed",
    );
  } catch (error) {
    console.error("[order-notifications] Не удалось отправить алерт:", error);
  }
}

/**
 * Письмо покупателю о текущем статусе заказа: заявка принята, оплата
 * получена и т. п. Заказ уже сменил статус, поэтому сбой письма не ломает
 * ни ответ покупателю, ни webhook — только попадает в лог.
 *
 * `status` — о каком статусе писать, если заказ мог уже уйти дальше:
 * оплаченный заказ со склада тут же переходит в сборку Ozon.
 */
export async function notifyCustomer(
  orderId: string,
  status?: OrderStatus,
): Promise<boolean> {
  try {
    const order = await getProductOrderById(orderId);
    if (!order) return false;
    const items = await getProductOrderItems(orderId);
    const covers = await getProductCoverImages(
      items.map((item) => item.productSlug),
    );
    return await sendOrderStatusEmail({
      order: { ...order, status: status ?? order.status },
      items: items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        image: covers.get(item.productSlug) ?? null,
      })),
      to: await getProductOrderCustomerEmail(order),
      siteUrl: siteUrl(),
    });
  } catch (error) {
    console.error(
      `[order-notifications] Не удалось написать покупателю о заказе ${orderId}:`,
      error,
    );
    return false;
  }
}

/** Покупатель дополнил заявку под заказ — сообщаем мастеру, не ломая ответ покупателю. */
export async function notifyMadeToOrderDetailsUpdated(
  orderId: string,
): Promise<void> {
  try {
    const order = await getProductOrderById(orderId);
    if (!order) return;
    await send(
      `${orderId}/${Date.now()}`,
      formatDetailsUpdatedMessage(order, await getProductOrderItems(orderId)),
      "order-details",
    );
  } catch (error) {
    console.error("[order-notifications] Не удалось отправить детали:", error);
  }
}
