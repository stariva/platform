/**
 * Ошибка Ozon Доставки. `infrastructure` — сбой не покупателя и не заказа, а
 * связи с Ozon или наших ключей: сеть, таймаут, 5xx, 401/403, протухший
 * refresh-токен, непонятный ответ. Из-за такого сбоя оформление не
 * блокируется — заказ принимается с ручной доставкой. Остальное (Ozon
 * отказал по существу: пункт выключен, адрес не обслуживается) покупателю
 * показывается как есть.
 */
export class OzonDeliveryError extends Error {
  readonly infrastructure: boolean;
  /** HTTP-статус ответа Ozon; нет — запрос до Ozon не дошёл или ответ не разобран. */
  readonly status: number | undefined;

  constructor(message: string, infrastructure: boolean, status?: number) {
    super(message);
    this.name = "OzonDeliveryError";
    this.infrastructure = infrastructure;
    this.status = status;
  }
}

/** Ozon ответил, что такого отправления нет: например, его ищут не по той схеме. */
export function isOzonNotFoundError(error: unknown): boolean {
  if (!(error instanceof OzonDeliveryError)) return false;
  return (
    error.status === 404 ||
    (error.status === 400 && /not[\s_]?found/i.test(error.message))
  );
}

export function isOzonInfrastructureError(
  error: unknown,
): error is OzonDeliveryError {
  return error instanceof OzonDeliveryError && error.infrastructure;
}

/**
 * HTTP-статусы, при которых виноваты не данные запроса: ключи (401, 403),
 * таймаут (408), лимиты (429) и любые 5xx.
 */
export function isInfrastructureStatus(status: number): boolean {
  return (
    status === 401 ||
    status === 403 ||
    status === 408 ||
    status === 425 ||
    status === 429 ||
    status >= 500
  );
}
