import { logger } from "@stariva/config";
import { db } from "@stariva/db";
import { productOrderPayments, productOrders } from "@stariva/db/schema";
import {
  orderUnpaidEmailSubject,
  StarivaOrderUnpaidEmail,
  sendEmail,
  wasEmailSent,
} from "@stariva/emails";
import { and, desc, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { fetchPayment } from "@/lib/payments/status";
import { siteUrl } from "@/lib/workshops/notifications";
import { isPaymentOverdue } from "./made-to-order-flow";
import { applyProductOrderPayment } from "./order-payment";
import {
  getProductCoverImages,
  getProductOrderById,
  getProductOrderItems,
} from "./orders";
import {
  dueProductUnpaidReminders,
  isFullyPrepaidAwaitingPayment,
  PRODUCT_UNPAID_MAX_AGE_MS,
  type ProductUnpaidCandidate,
} from "./product-unpaid-schedule";

type ProductOrder = NonNullable<
  Awaited<ReturnType<typeof getProductOrderById>>
>;

/** Оплата уже записана, даже если уведомление мастеру не удалось. */
async function retryDepositNotifications(): Promise<number> {
  const deposits = await db
    .select({
      id: productOrderPayments.id,
      orderId: productOrderPayments.orderId,
      providerId: productOrderPayments.yookassaPaymentId,
    })
    .from(productOrderPayments)
    .innerJoin(
      productOrders,
      eq(productOrders.id, productOrderPayments.orderId),
    )
    .where(
      and(
        eq(productOrders.kind, "made_to_order"),
        sql`${productOrders.depositAmount} = ${productOrders.amountTotal}`,
        sql`${productOrders.depositAmount} > 0`,
        eq(productOrderPayments.type, "deposit"),
        eq(productOrderPayments.status, "succeeded"),
        isNull(productOrderPayments.staffNotifiedAt),
        isNotNull(productOrderPayments.yookassaPaymentId),
      ),
    );

  let failed = 0;
  for (const { id, orderId, providerId } of deposits) {
    if (!providerId) continue;
    try {
      const payment = await fetchPayment(providerId);
      if (
        payment?.status !== "succeeded" ||
        !payment.paid ||
        payment.metadata?.orderPaymentId !== id
      ) {
        throw new Error("deposit_payment_not_confirmed");
      }
      await applyProductOrderPayment(orderId, payment);
    } catch (error) {
      failed++;
      logger.error("product_order.deposit_notification_retry.failed", error, {
        orderId,
        orderPaymentId: id,
      });
    }
  }
  return failed;
}

/** Заказы с мгновенной полной оплатой, созданные за окно напоминаний. */
async function loadCandidates(now: Date): Promise<ProductUnpaidCandidate[]> {
  const rows = await db
    .select({
      id: productOrders.id,
      number: productOrders.number,
      status: productOrders.status,
      createdAt: productOrders.createdAt,
      paymentDueAt: productOrders.paymentDueAt,
      amountTotal: productOrders.amountTotal,
      amountDelivery: productOrders.amountDelivery,
      depositAmount: productOrders.depositAmount,
      contactEmail: productOrders.contactEmail,
    })
    .from(productOrders)
    .where(
      and(
        eq(productOrders.kind, "made_to_order"),
        eq(productOrders.status, "awaiting_deposit"),
        isNotNull(productOrders.contactEmail),
        gte(
          productOrders.createdAt,
          new Date(now.getTime() - PRODUCT_UNPAID_MAX_AGE_MS),
        ),
        sql`${productOrders.depositAmount} = ${productOrders.amountTotal}`,
        sql`${productOrders.depositAmount} > 0`,
      ),
    );
  return rows.flatMap((row) =>
    row.contactEmail === null
      ? []
      : [{ ...row, contactEmail: row.contactEmail }],
  );
}

/**
 * Вебхук мог потеряться или опоздать: перед письмом сверяем все ещё
 * ожидающие попытки оплаты с провайдером. Если хоть одна оплата прошла,
 * applyProductOrderPayment переведёт заказ дальше, и письмо не уйдёт.
 */
async function verifiedUnpaidOrder(
  candidate: ProductUnpaidCandidate,
  now: Date,
): Promise<ProductOrder | null> {
  const payments = await db
    .select()
    .from(productOrderPayments)
    .where(
      and(
        eq(productOrderPayments.orderId, candidate.id),
        eq(productOrderPayments.type, "deposit"),
      ),
    )
    .orderBy(desc(productOrderPayments.createdAt));

  // Без созданного платежа это не «незавершённая оплата», а сбой оформления:
  // такой заказ разбираем по ошибкам checkout, а не напоминанием покупателю.
  if (!payments.some((payment) => payment.yookassaPaymentId)) return null;

  for (const row of payments) {
    if (row.status !== "pending" || !row.yookassaPaymentId) continue;
    const payment = await fetchPayment(row.yookassaPaymentId);
    if (payment) await applyProductOrderPayment(candidate.id, payment);
  }

  const fresh = await getProductOrderById(candidate.id);
  if (!fresh || !isFullyPrepaidAwaitingPayment(fresh)) return null;
  return isPaymentOverdue(fresh, now) ? null : fresh;
}

const dueLabel = (date: Date) =>
  new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Moscow",
  }).format(date);

function reminderUrl(orderId: string): string {
  return `${siteUrl()}/order/${orderId}?utm_source=email&utm_medium=reminder&utm_campaign=unpaid-order`;
}

async function deliver(
  candidate: ProductUnpaidCandidate,
  now: Date,
): Promise<boolean> {
  const order = await verifiedUnpaidOrder(candidate, now);
  if (!order) return false;

  const idempotencyKey = `product-order:${order.id}:unpaid:email`;
  if (await wasEmailSent(idempotencyKey)) return false;

  const items = await getProductOrderItems(order.id);
  const covers = await getProductCoverImages(
    items.map((item) => item.productSlug),
  );
  if (isPaymentOverdue(order)) return false;

  await sendEmail({
    idempotencyKey,
    to: [candidate.contactEmail],
    subject: orderUnpaidEmailSubject({ orderNumber: order.number }),
    react: StarivaOrderUnpaidEmail({
      orderNumber: order.number,
      orderUrl: reminderUrl(order.id),
      items: items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        image: covers.get(item.productSlug) ?? null,
      })),
      amountTotal: order.amountTotal,
      amountDelivery: order.amountDelivery,
      paymentDueLabel: order.paymentDueAt ? dueLabel(order.paymentDueAt) : null,
    }),
  });
  return true;
}

/**
 * Одно письмо «оплата не завершилась» для товарных заказов с мгновенной
 * полной оплатой: через час после оформления, если заказ всё ещё ждёт оплату.
 * Повторы воркера безопасны — отправленное отсекается ключом идемпотентности.
 */
export async function runProductUnpaidOrderSweep(now = new Date()) {
  // Оплаченный заказ больше не ждёт депозит и может выйти из окна напоминаний.
  let failed = await retryDepositNotifications();
  const candidates = await loadCandidates(now);
  const due = dueProductUnpaidReminders(candidates, now);
  const byId = new Map(
    candidates.map((candidate) => [candidate.id, candidate]),
  );

  let delivered = 0;
  for (const { id } of due) {
    const candidate = byId.get(id);
    if (!candidate) continue;
    try {
      if (await deliver(candidate, now)) delivered++;
    } catch (error) {
      failed++;
      logger.error("product_order.unpaid_reminder.failed", error, {
        orderId: id,
      });
    }
  }
  return { checked: candidates.length, delivered, failed };
}
