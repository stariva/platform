/** Общий сезонный дедлайн заказа к празднику по московскому времени. */
export const ORDER_DEADLINE_DAY = 20;
export const ORDER_DEADLINE_LABEL = `${ORDER_DEADLINE_DAY} декабря`;
/** Конец дня дедлайна текущего сезона (Новый год 2027) по Москве. */
export const ORDER_DEADLINE_ENDS_AT = Date.parse("2026-12-21T00:00:00+03:00");

export function isOrderDeadlinePassed(now = new Date()): boolean {
  return now.getTime() >= ORDER_DEADLINE_ENDS_AT;
}
