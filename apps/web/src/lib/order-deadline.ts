/** Общий сезонный дедлайн заказа к празднику по московскому времени. */
export const ORDER_DEADLINE_DAY = 20;
export const ORDER_DEADLINE_LABEL = `${ORDER_DEADLINE_DAY} декабря`;

export function isOrderDeadlinePassed(now = new Date()): boolean {
  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Moscow",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const month = Number(dateParts.find((part) => part.type === "month")?.value);
  const day = Number(dateParts.find((part) => part.type === "day")?.value);
  return month === 12 && day > ORDER_DEADLINE_DAY;
}
