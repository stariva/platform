/**
 * Отбор товарных заказов, которым пора отправить письмо «оплата не
 * завершилась». Только чистая логика времени и статуса: база и почта живут
 * в product-unpaid-reminder.ts.
 */

const HOUR = 3600 * 1000;

/** Человек мог просто долго платить или проходить подтверждение банка. */
export const PRODUCT_UNPAID_DELAY_MS = HOUR;
/** Через сутки напоминание уже некстати; ссылка на заказ всё равно живёт дольше. */
export const PRODUCT_UNPAID_MAX_AGE_MS = 24 * HOUR;

export interface ProductUnpaidCandidate {
  id: string;
  number: number;
  status: string;
  createdAt: Date;
  paymentDueAt: Date | null;
  amountTotal: number;
  amountDelivery: number;
  depositAmount: number | null;
  contactEmail: string;
}

/**
 * Напоминаем только о заказах с мгновенной полной оплатой. Обычные заказы
 * под заказ уже получают статусное письмо после согласования, а заказ из
 * наличия после отмены платежа нельзя доплатить на той же странице.
 */
export function isFullyPrepaidAwaitingPayment(
  order: Pick<
    ProductUnpaidCandidate,
    "status" | "amountTotal" | "depositAmount"
  >,
): boolean {
  return (
    order.status === "awaiting_deposit" &&
    order.depositAmount !== null &&
    order.depositAmount > 0 &&
    order.depositAmount === order.amountTotal
  );
}

/** Заказы, которым пора написать. Дедупликация отправки — ключом идемпотентности письма. */
export function dueProductUnpaidReminders(
  candidates: ProductUnpaidCandidate[],
  now: Date,
): ProductUnpaidCandidate[] {
  return candidates.filter((order) => {
    if (!isFullyPrepaidAwaitingPayment(order)) return false;
    if (order.paymentDueAt !== null && order.paymentDueAt <= now) return false;
    const age = now.getTime() - order.createdAt.getTime();
    return age >= PRODUCT_UNPAID_DELAY_MS && age <= PRODUCT_UNPAID_MAX_AGE_MS;
  });
}
