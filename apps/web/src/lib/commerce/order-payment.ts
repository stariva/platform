import {
  isFullyPrepaidMadeToOrder,
  type MadeToOrderPaymentType,
  madeToOrderReceiptLines,
} from "@/lib/commerce/made-to-order-flow";
import {
  notifyCustomer,
  notifyMadeToOrderPayment,
  notifyOrderPaid,
  notifyOzonOrderFailed,
} from "@/lib/commerce/order-notifications";
import {
  applyMadeToOrderPayment,
  attachOzonOrder,
  claimProductOrderShipment,
  getOrderPayment,
  getProductOrderById,
  getProductOrderCustomerEmail,
  getProductOrderItems,
  listOrderPayments,
  markOrderPaymentCanceled,
  markOrderPaymentSucceeded,
  markProductOrderCanceled,
  markProductOrderOzonFailed,
  markProductOrderPaid,
} from "@/lib/commerce/orders";
import { issueNpdReceipt } from "@/lib/npd/issue";
import { createOzonDeliveryOrder } from "@/lib/ozon-delivery/client";
import type { DeliveryCheckoutResponse } from "@/lib/ozon-delivery/types";
import { kopecksToValue, type Payment } from "@/lib/payments/payment";
import { fetchPayment } from "@/lib/payments/status";
import { grantKitWorkshops } from "@/lib/workshops/kit-access";

import { createMadeToOrderShipment } from "./made-to-order-shipment";
import { discountedReceiptItems } from "./promo-codes";

type ProductOrder = NonNullable<
  Awaited<ReturnType<typeof getProductOrderById>>
>;

/**
 * Применяет статус платежа к заказу товаров: оплата → письмо покупателю,
 * отправление в Ozon Доставка, уведомление мастеру. Платёж должен быть
 * получен у провайдера (API YooKassa, подписанное уведомление Robokassa),
 * а не из тела запроса как есть. Идемпотентно: его вызывают и вебхук,
 * и страница заказа, и они могут пересечься.
 */
export async function applyProductOrderPayment(
  orderId: string,
  payment: Payment,
): Promise<void> {
  const canceled = payment.status === "canceled";
  const succeeded = payment.status === "succeeded" && payment.paid;

  const order = await getProductOrderById(orderId);
  if (!order) return;

  // Изделие под заказ оплачивается по этапам: ни Ozon, ни склада
  if (order.kind === "made_to_order") {
    await handleMadeToOrderPayment(order, payment, canceled, succeeded);
    return;
  }

  if (canceled) {
    await markProductOrderCanceled(orderId);
    return;
  }
  if (!succeeded) return;

  const expectedValue = (order.amountTotal / 100).toFixed(2);
  if (payment.amount.value !== expectedValue) {
    console.error(
      `[payments/webhook] Несовпадение суммы для заказа товаров ${orderId}: ожидалось ${expectedValue}, получено ${payment.amount.value}`,
    );
    return;
  }

  // Письмо покупателю — до Ozon: сбой отправления не должен задержать
  // подтверждение оплаты, а повтор webhook письмо не продублирует
  if (await markProductOrderPaid(orderId)) {
    await notifyCustomer(orderId, "paid");
  }

  // С набором идёт мастер-класс — уроки на почту сразу, не дожидаясь посылки.
  // Сбой выдачи доступа прерывает оплату: вебхук повторит попытку, тогда
  // уроки выйдут перед отправлением
  await grantKitWorkshops(orderId);

  const manualDelivery = order.deliveryMethod === "manual";
  let attemptId: string | null = null;
  try {
    // До Ozon: сбой отправления бросает ошибку, а чек нужен в любом случае
    const items = await getProductOrderItems(orderId);
    await issueNpdReceipt({
      payment,
      target: { kind: "product", orderId },
      services: [
        ...items.map((i) => ({
          name: i.name,
          amount: i.price,
          quantity: i.quantity,
        })),
        ...(order.amountDelivery > 0
          ? [{ name: "Доставка", amount: order.amountDelivery, quantity: 1 }]
          : []),
      ],
      email: {
        to: await getProductOrderCustomerEmail(order),
        subject: `заказу №${order.number}`,
      },
      expected: 1,
    });

    if (manualDelivery) {
      // Ozon не ответил при оформлении, расчёта нет: отправление в Ozon
      // не создаём. Мастер получит адрес в уведомлении и отправит заказ сама.
      console.warn(
        `[payments/webhook] Заказ товаров ${orderId} оплачен с ручной доставкой: отправление в Ozon Доставка создаёт мастер`,
      );
    } else {
      attemptId = await claimProductOrderShipment(orderId);
      if (!attemptId) return;

      const delivery =
        order.deliveryMethod === "pickup"
          ? { method: "pickup" as const, pointId: order.deliveryPointId ?? "" }
          : {
              method: "courier" as const,
              address:
                (order.deliveryAddress as { address: string })?.address ?? "",
              latitude: (order.deliveryAddress as { lat: number })?.lat ?? 0,
              longitude: (order.deliveryAddress as { lng: number })?.lng ?? 0,
            };

      const ozonOrder = await createOzonDeliveryOrder({
        items: items.map((i) => {
          if (i.ozonSku === null) {
            throw new Error(`order_item_without_ozon_sku:${i.id}`);
          }
          return { sku: i.ozonSku, quantity: i.quantity, price: i.price };
        }),
        delivery,
        recipient: {
          name: order.contactName,
          phone: order.contactPhone,
          email: order.contactEmail ?? undefined,
        },
        checkout: order.checkoutSnapshot as DeliveryCheckoutResponse,
      });

      await attachOzonOrder(
        orderId,
        attemptId,
        ozonOrder.orderId,
        ozonOrder.postingNumbers,
      );
      console.info(
        `[payments/webhook] Заказ товаров ${orderId} оплачен, создан заказ Ozon Доставка ${ozonOrder.orderId}`,
      );
    }
  } catch (error) {
    if (manualDelivery) {
      // Отправление вручную: сбой чека не про Ozon, повтор webhook доделает
      console.error(
        `[payments/webhook] Заказ ${orderId} с ручной доставкой: не удалось подготовить чек:`,
        error,
      );
      throw error;
    }
    console.error(
      `[payments/webhook] КРИТИЧНО: заказ ${orderId} оплачен, но создание заказа в Ozon Доставка не удалось:`,
      error,
    );
    // Подготовка чека могла упасть до захвата отправления.
    attemptId ??= await claimProductOrderShipment(orderId);
    if (attemptId) {
      await markProductOrderOzonFailed(orderId, attemptId);
      await notifyOzonOrderFailed(orderId);
    }
    throw error;
  }

  // Заказ уже создан в Ozon — сбой уведомления не должен заставлять YooKassa
  // повторять webhook, поэтому здесь он только попадает в лог. С ручной
  // доставкой иначе: уведомление — единственный сигнал создать отправление,
  // и потерянное оставит оплаченный заказ без отправки. Повтор безопасен:
  // notifyOrderPaid при сбое возвращает захват, письмо покупателю уходит
  // только при первой отметке об оплате, а чек выпускается один раз на платёж.
  try {
    await notifyOrderPaid(orderId);
  } catch (error) {
    console.error(
      `[payments/webhook] Не удалось уведомить мастера о заказе ${orderId}:`,
      error,
    );
    if (manualDelivery) throw error;
  }
}

function refundedInFull(payment: Payment, row: { amount: number }): boolean {
  const refunded = payment.refunded_amount?.value;
  return (
    refunded !== undefined && Math.round(Number(refunded) * 100) >= row.amount
  );
}

/**
 * Оплата этапа заказа под заказ. Сумму сверяем со строкой платежа — ровно
 * столько мы запросили у YooKassa. Успешная оплата записывается всегда, даже
 * если заказ её уже не ждёт (двойная оплата, мастер изменил условия): деньги
 * пришли, и мастер должен об этом узнать.
 */
async function handleMadeToOrderPayment(
  order: ProductOrder,
  payment: Payment,
  canceled: boolean,
  succeeded: boolean,
) {
  const orderId = order.id;
  const rowId = payment.metadata?.orderPaymentId;
  const row = rowId ? await getOrderPayment(rowId) : null;
  if (!row || row.orderId !== orderId) {
    console.error(
      `[payments/webhook] Платёж ${payment.id} по заказу под заказ ${orderId} без своей строки платежа`,
    );
    return;
  }

  if (canceled) {
    await markOrderPaymentCanceled(row.id);
    return;
  }
  if (!succeeded) return;

  if (payment.amount.value !== kopecksToValue(row.amount)) {
    console.error(
      `[payments/webhook] Несовпадение суммы платежа ${row.id} по заказу ${orderId}: ожидалось ${kopecksToValue(row.amount)}, получено ${payment.amount.value}`,
    );
    return;
  }

  // Оплату и этап пишем раздельно: если этап не продвинулся после отметки,
  // повтор вебхука или сверка продвинут его. Но только пока мастеру о платеже
  // не сообщали: о незачтённом платеже мастер уже знает и могла его вернуть,
  // и новое утверждение условий не должно зачесть его задним числом
  const refunded = Number(payment.refunded_amount?.value ?? 0) > 0;
  if (refunded && row.status === "pending" && refundedInFull(payment, row)) {
    // Деньги вернули раньше, чем мы узнали об оплате: этап она не оплатила, и
    // как успешная она сделала бы следующую оплату этапа «двойной»
    await markOrderPaymentCanceled(row.id);
    return;
  }
  const firstMark = await markOrderPaymentSucceeded(row.id);
  const applied =
    !refunded &&
    (firstMark || !row.staffNotifiedAt) &&
    (await applyMadeToOrderPayment(orderId, row.type, row.amount));
  if (applied) {
    console.info(
      `[payments/webhook] Заказ под заказ ${orderId}: оплачен этап ${row.type}`,
    );
    await notifyCustomer(orderId);
  } else if (firstMark) {
    console.error(
      `[payments/webhook] КРИТИЧНО: заказ под заказ ${orderId} не ждал оплату ${row.id} (${row.type})`,
    );
  }

  // Финальная доплата завершает оплату; повтор вебхука повторит выдачу.
  if (row.type === "balance") {
    try {
      await grantKitWorkshops(orderId);
    } catch (error) {
      console.error(
        `[payments/webhook] Не удалось открыть мастер-класс к набору ${orderId}:`,
        error,
      );
    }
  }

  // Чек на каждый этап — до уведомления мастеру, которое может бросить ошибку
  const [items, payments] = await Promise.all([
    getProductOrderItems(orderId),
    listOrderPayments(orderId),
  ]);
  await issueNpdReceipt({
    payment,
    target: { kind: "product", orderId },
    services:
      row.type === "deposit" &&
      row.amount === order.amountTotal &&
      isFullyPrepaidMadeToOrder(order)
        ? [
            // Мгновенный заказ оплачен целиком одним платежом: в чеке —
            // сами изделия и доставка, а не авансовая «предоплата»
            ...discountedReceiptItems(items, order.amountDiscount),
            ...(order.amountDelivery > 0
              ? [
                  {
                    name: "Доставка",
                    amount: order.amountDelivery,
                    quantity: 1,
                  },
                ]
              : []),
          ]
        : madeToOrderReceiptLines(
            items[0]?.name ?? "Изделие на заказ",
            row,
            order.amountDelivery,
          ),
    email: {
      to: await getProductOrderCustomerEmail(order),
      subject: `заказу №${order.number}`,
    },
    expected: payments.filter((p) => p.status === "succeeded").length,
  });

  // Сбой отправления не должен задержать уведомление об оплате: мастеру важны оба
  let shipmentError: unknown;
  if (row.type === "balance") {
    // Заказ может оказаться созданным в Ozon, но не подтверждённым: тогда
    // уведомление об этой оплате (оно могло уйти при прошлой попытке без этого
    // предупреждения) снова станет неотправленным — об этом знает сама оплата
    await createMadeToOrderShipment(orderId, row.id).catch((error: unknown) => {
      shipmentError = error;
    });
  }

  // При сбое бросает ошибку — YooKassa повторит webhook, и мы отправим снова
  await notifyMadeToOrderPayment(row.id);
  if (shipmentError) throw shipmentError;
}

function awaitedMadeToOrderPaymentType(
  order: ProductOrder,
): MadeToOrderPaymentType | null {
  if (order.kind !== "made_to_order") return null;
  if (order.status === "awaiting_deposit") return "deposit";
  if (order.status === "awaiting_balance") return "balance";
  return null;
}

/**
 * Покупатель открыл страницу заказа, а вебхук ещё не отметил оплату — потерян
 * или опаздывает. Спрашиваем статус у провайдера сами: у заказа из наличия
 * по paymentId, у заказа под заказ — по ожидаемой строке этапа. Срок оплаты
 * здесь не отсекает сверку: деньги могли прийти по ссылке, выданной до срока.
 * Сбой не страшен — вернём заказ как есть, вебхук или следующее открытие
 * страницы догонят.
 */
export async function syncPendingProductOrder(
  order: ProductOrder,
): Promise<ProductOrder> {
  if (order.kind === "stock") {
    if (order.status !== "pending" || !order.paymentId) return order;
    try {
      const payment = await fetchPayment(order.paymentId);
      if (payment) await applyProductOrderPayment(order.id, payment);
    } catch (error) {
      console.error(
        `[payments] Не удалось сверить заказ товаров ${order.id}:`,
        error,
      );
    }
    return (await getProductOrderById(order.id)) ?? order;
  }

  const type = awaitedMadeToOrderPaymentType(order);
  if (!type) return order;

  // Успешная строка при заказе, всё ещё ждущем этап, — этап не продвинулся
  // после отметки оплаты. Сверяем все строки, а не до первой оплаты: по
  // второй ссылке тоже могли заплатить, а после смены статуса заказ выпадет
  // из фоновой сверки
  const rows = (await listOrderPayments(order.id))
    .filter(
      (row) =>
        row.type === type &&
        (row.status === "pending" || row.status === "succeeded") &&
        row.yookassaPaymentId,
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  let current = order;
  for (const row of rows) {
    if (!row.yookassaPaymentId) continue;
    try {
      const payment = await fetchPayment(row.yookassaPaymentId);
      if (payment) await applyProductOrderPayment(order.id, payment);
    } catch (error) {
      console.error(
        `[payments] Не удалось сверить платёж ${row.id} заказа под заказ ${order.id}:`,
        error,
      );
    }
    current = (await getProductOrderById(order.id)) ?? current;
  }
  return current;
}
