import { getFboPosting, getFbsPosting } from "./client";
import { isOzonNotFoundError } from "./errors";
import type { DeliveryCheckoutResponse, Posting } from "./types";

export interface PostingStatus {
  postingNumber: string;
  status: string;
}

/**
 * Номер отправления не говорит, со склада Ozon (FBO) оно или со склада
 * продавца (FBS), а смешанный заказ содержит оба вида. Сначала спрашиваем ту
 * схему, что вероятнее по расчёту при оформлении, и только если Ozon ответил
 * «такого отправления нет» — другую. Сбой связи пробрасываем: по нему схему
 * не угадать.
 */
export async function getOzonPosting(
  postingNumber: string,
  checkoutSnapshot: unknown,
): Promise<Posting> {
  const splits =
    (checkoutSnapshot as DeliveryCheckoutResponse | null)?.splits ?? [];
  const fboFirst =
    splits.length > 0 &&
    splits.every((split) => split.deliverySchema === "FBO");
  const [first, second] = fboFirst
    ? [getFboPosting, getFbsPosting]
    : [getFbsPosting, getFboPosting];
  try {
    return await first(postingNumber);
  } catch (error) {
    if (!isOzonNotFoundError(error)) throw error;
    return second(postingNumber);
  }
}

/** Статусы отправлений Ozon по заказу; недоступный ответ — «unknown», а не ошибка страницы. */
export async function getPostingStatuses(
  postingNumbers: string[] | null,
  checkoutSnapshot: unknown,
): Promise<PostingStatus[]> {
  if (!postingNumbers || postingNumbers.length === 0) return [];
  return Promise.all(
    postingNumbers.map(async (postingNumber) => {
      try {
        const posting = await getOzonPosting(postingNumber, checkoutSnapshot);
        return {
          postingNumber,
          status:
            posting.substatus === "posting_in_pickup_point"
              ? "ready_for_pickup"
              : posting.status,
        };
      } catch {
        return { postingNumber, status: "unknown" };
      }
    }),
  );
}
