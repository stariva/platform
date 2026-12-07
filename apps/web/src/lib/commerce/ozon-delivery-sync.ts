import {
  getBusinessPostingsInfo,
  isOzonBusinessDeliveryConfigured,
} from "@/lib/ozon-business-delivery/client";
import { isOzonDeliveryConfigured } from "@/lib/ozon-delivery/client";
import { getOzonPosting } from "@/lib/ozon-delivery/postings";
import type { Posting } from "@/lib/ozon-delivery/types";
import { notifyCustomer } from "./order-notifications";
import {
  listOzonDeliveryTrackingOrders,
  markOzonDeliveryStatusChecked,
  moveProductOrderDeliveryStatus,
  type TrackedDeliveryOrderStatus,
  type TrackedDeliveryTargetStatus,
} from "./orders";

export interface OzonOrderDeliverySyncResult {
  /** Заказов с активными отправлениями просмотрено. */
  checked: number;
  /** Заказов переведено в новый статус. */
  transitioned: number;
  /** Покупателям ушло письмо о новом статусе. */
  notified: number;
  /** Заказов, по которым Ozon не отдал полный статус. */
  failed: number;
  /** Без ключей соответствующего API такие заказы не опрашиваются. */
  sellerConfigured: boolean;
  businessConfigured: boolean;
}

type NormalizedPostingStatus =
  | "shipped"
  | "ready_for_pickup"
  | "delivered"
  | null;

function normalize(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * Seller API: «в пункте выдачи» — подстатус, а не основной статус. Статус
 * delivering там держится и в пути, и в пункте, поэтому подстатус важнее.
 */
function sellerStatus(posting: Posting): NormalizedPostingStatus {
  const status = normalize(posting.status);
  const substatus = normalize(posting.substatus);
  if (status === "delivered" || substatus === "posting_delivered") {
    return "delivered";
  }
  if (substatus === "posting_in_pickup_point") return "ready_for_pickup";
  if (
    status === "delivering" ||
    status === "sent_by_seller" ||
    status === "driver_pickup"
  ) {
    return "shipped";
  }
  return null;
}

/** Delivery API для бизнеса: «в пункте выдачи» приходит самим статусом. */
function businessStatus(status: string | null): NormalizedPostingStatus {
  const value = normalize(status);
  if (value === "delivered") return "delivered";
  if (value === "ready_for_pickup" || value === "in_delivery_point") {
    return "ready_for_pickup";
  }
  if (value === "sent" || value === "delivering" || value === "on_way") {
    return "shipped";
  }
  return null;
}

/**
 * Несколько посылок одного заказа двигаются вместе: доставленным заказ
 * становится только когда получены все, в пункт выдачи — когда каждая либо
 * уже там, либо получена. Пока хотя бы одна посылка не вышла в путь, статус
 * не двигаем: письмо не должно опережать самую медленную часть заказа.
 */
function aggregateStatus(
  statuses: NormalizedPostingStatus[],
): TrackedDeliveryTargetStatus | null {
  if (statuses.length === 0 || statuses.includes(null)) return null;
  if (statuses.every((status) => status === "delivered")) return "delivered";
  if (
    statuses.every(
      (status) => status === "ready_for_pickup" || status === "delivered",
    )
  ) {
    return "ready_for_pickup";
  }
  return "shipped";
}

const RANK: Record<TrackedDeliveryOrderStatus | "delivered", number> = {
  fulfilling: 0,
  shipped: 1,
  ready_for_pickup: 2,
  delivered: 3,
};

async function stockOrderStatus(
  postingNumbers: string[],
  checkoutSnapshot: unknown,
): Promise<NormalizedPostingStatus[]> {
  // Один неотвечающий запрос не должен двигать заказ по остальным посылкам:
  // неизвестная часть может ещё ехать, и письмо будет неправдой. Ошибка уйдёт
  // наверх, заказ останется до следующего прогона.
  return Promise.all(
    postingNumbers.map(async (postingNumber) =>
      sellerStatus(await getOzonPosting(postingNumber, checkoutSnapshot)),
    ),
  );
}
async function businessOrderStatus(
  postingNumbers: string[],
): Promise<NormalizedPostingStatus[] | null> {
  const postings = await getBusinessPostingsInfo(postingNumbers);
  const byNumber = new Map(
    postings.map((posting) => [posting.postingNumber, posting.status]),
  );
  if (postingNumbers.some((postingNumber) => !byNumber.has(postingNumber))) {
    return null;
  }
  return postingNumbers.map((postingNumber) =>
    businessStatus(byNumber.get(postingNumber) ?? null),
  );
}

/**
 * Опрос Ozon о движении активных заказов. Письмо покупателю идёт только после
 * сохранения нового статуса; само письмо имеет ключ идемпотентности, поэтому
 * повтор прогона не продублирует его.
 */
export async function syncOzonOrderDeliveryStatuses(): Promise<OzonOrderDeliverySyncResult> {
  const result: OzonOrderDeliverySyncResult = {
    checked: 0,
    transitioned: 0,
    notified: 0,
    failed: 0,
    sellerConfigured: isOzonDeliveryConfigured(),
    businessConfigured: isOzonBusinessDeliveryConfigured(),
  };

  const orders = await listOzonDeliveryTrackingOrders({
    seller: result.sellerConfigured,
    business: result.businessConfigured,
  });
  for (const order of orders) {
    const postingNumbers = order.ozonPostingNumbers ?? [];
    if (postingNumbers.length === 0) continue;
    if (order.kind === "stock" && !result.sellerConfigured) continue;
    if (order.kind === "made_to_order" && !result.businessConfigured) continue;
    result.checked++;
    // SQL отбирает только эти три статуса, но Drizzle тип всей колонки шире.
    const currentStatus = order.status as TrackedDeliveryOrderStatus;

    try {
      const statuses =
        order.kind === "stock"
          ? await stockOrderStatus(postingNumbers, order.checkoutSnapshot)
          : await businessOrderStatus(postingNumbers);
      if (!statuses) {
        result.failed++;
        continue;
      }
      const target = aggregateStatus(statuses);
      if (!target || RANK[target] <= RANK[currentStatus]) continue;

      const moved = await moveProductOrderDeliveryStatus(
        order.id,
        currentStatus,
        target,
      );
      if (!moved) continue;
      result.transitioned++;
      if (await notifyCustomer(order.id, target)) result.notified++;
    } catch (error) {
      result.failed++;
      console.error(
        `[ozon-delivery-sync] Не удалось синхронизировать заказ ${order.id}:`,
        error,
      );
    } finally {
      await markOzonDeliveryStatusChecked(order.id).catch((error: unknown) =>
        console.error(
          `[ozon-delivery-sync] Не удалось отметить проверку заказа ${order.id}:`,
          error,
        ),
      );
    }
  }

  return result;
}
