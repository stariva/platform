import { and, db, inArray, isNotNull, lt, sql } from "@stariva/db";
import {
  metrikaGoals,
  metrikaHits,
  metrikaOfflineUploads,
  orders,
  productOrders,
} from "@stariva/db/schema";
import { z } from "zod";
import { metrikaFetch } from "./metrika";

/**
 * Досылка конверсий в Метрику сервером. Браузерные цели доходят далеко не
 * всегда: покупатель не возвращается из платёжки на страницу заказа, режет
 * трекеры или не дал согласие на аналитику. При этом CPA-кампании Директа
 * («оплата за покупку») учатся именно на конверсиях — каждая потерянная
 * конверсия это не только невидимая продажа, но и худшее обучение стратегии.
 *
 * Поэтому раз в день заказы с ClientID Метрики уходят в офлайн-конверсии
 * (ClientID лежит в visitor->>'ymClientId' ещё на шаге оформления). Метрика
 * сама привязывает их к последнему визиту браузера, а Директ видит их как
 * конверсии своих кампаний.
 *
 * Дедупликация двумя способами:
 * 1. Своя таблица metrika_offline_uploads — одна конверсия на заказ и цель.
 * 2. Проверка по выгруженным хитам Метрики: если браузер сам успел отправить
 *    эту цель, серверную не шлём — в кампаниях с оплатой за конверсию дубль
 *    это лишнее списание. Чтобы хиты успели выгрузиться, берём конверсии
 *    только по вчерашний день включительно (cron хитов идёт раньше).
 */

export interface OfflineConversion {
  orderKind: "workshop" | "product";
  orderId: string;
  goal: string;
  clientId: string;
  conversionAt: Date;
  priceRub: number;
}

/** Цели комбо: bundle_slug заказа мастер-класса → цель оплаты комбо. */
const BUNDLE_GOALS: Record<string, string> = {
  "elka-makrame-kombo": "elka_kombo_paid",
};

const rubles = (kopecks: number) => Math.round(kopecks) / 100;

function workshopConversions(order: {
  id: string;
  clientId: string;
  amount: number;
  paidAt: Date;
  bundleSlug: string | null;
}): OfflineConversion[] {
  const base = {
    orderKind: "workshop" as const,
    orderId: order.id,
    clientId: order.clientId,
    conversionAt: order.paidAt,
    priceRub: rubles(order.amount),
  };
  const list: OfflineConversion[] = [{ ...base, goal: "workshop_paid" }];
  const bundleGoal = order.bundleSlug ? BUNDLE_GOALS[order.bundleSlug] : null;
  if (bundleGoal) list.push({ ...base, goal: bundleGoal });
  return list;
}

/** Конверсии по всем заказам с ClientID, которых ещё нет в загрузках. */
export async function collectOfflineConversions(
  now = new Date(),
): Promise<OfflineConversion[]> {
  // Хиты за сегодня ещё не выгружены — берём конверсии только до начала
  // сегодняшнего дня, иначе дедупликация по браузерным целям не сработает.
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);

  const already = db
    .select({
      orderKind: metrikaOfflineUploads.orderKind,
      orderId: metrikaOfflineUploads.orderId,
      goal: metrikaOfflineUploads.goal,
    })
    .from(metrikaOfflineUploads);

  const workshopRows = await db
    .select({
      id: orders.id,
      amount: orders.amount,
      paidAt: orders.paidAt,
      bundleSlug: orders.bundleSlug,
      clientId: sql<string>`${orders.visitor}->>'ymClientId'`,
    })
    .from(orders)
    .where(
      and(
        sql`${orders.status} = 'paid'`,
        isNotNull(orders.paidAt),
        lt(orders.paidAt, startOfToday),
        isNotNull(sql`${orders.visitor}->>'ymClientId'`),
      ),
    );

  const productRows = await db
    .select({
      id: productOrders.id,
      status: productOrders.status,
      amountTotal: productOrders.amountTotal,
      createdAt: productOrders.createdAt,
      paidAt: productOrders.paidAt,
      clientId: sql<string>`${productOrders.visitor}->>'ymClientId'`,
    })
    .from(productOrders)
    .where(
      and(
        lt(productOrders.createdAt, startOfToday),
        isNotNull(sql`${productOrders.visitor}->>'ymClientId'`),
      ),
    );

  const uploaded = new Set(
    (await already).map((row) => `${row.orderKind}:${row.orderId}:${row.goal}`),
  );
  const fresh: OfflineConversion[] = [];

  for (const row of workshopRows) {
    for (const conversion of workshopConversions({
      id: row.id,
      clientId: row.clientId,
      amount: row.amount,
      paidAt: row.paidAt as Date,
      bundleSlug: row.bundleSlug,
    })) {
      const key = `${conversion.orderKind}:${conversion.orderId}:${conversion.goal}`;
      if (!uploaded.has(key)) fresh.push(conversion);
    }
  }

  for (const row of productRows) {
    const base = {
      orderKind: "product" as const,
      orderId: row.id,
      clientId: row.clientId,
    };
    const created: OfflineConversion = {
      ...base,
      goal: "order_created",
      conversionAt: row.createdAt,
      priceRub: rubles(row.amountTotal),
    };
    if (!uploaded.has(`product:${row.id}:order_created`)) fresh.push(created);

    // Возвращённый заказ — не конверсия, даже если оплата когда-то прошла.
    if (row.paidAt && row.paidAt < startOfToday && row.status !== "refunded") {
      const paid: OfflineConversion = {
        ...base,
        goal: "order_paid",
        conversionAt: row.paidAt,
        priceRub: rubles(row.amountTotal),
      };
      if (!uploaded.has(`product:${row.id}:order_paid`)) fresh.push(paid);
    }
  }

  return fresh;
}

export interface BrowserGoalHit {
  goal: string;
  at: Date;
}

/** Хиты с целями заказов по этим браузерам: clientId → моменты достижения целей. */
async function browserGoalHits(
  clientIds: string[],
): Promise<Map<string, BrowserGoalHit[]>> {
  const result = new Map<string, BrowserGoalHit[]>();
  if (!clientIds.length) return result;

  const goalRows = await db
    .select({ id: metrikaGoals.id, name: metrikaGoals.name })
    .from(metrikaGoals)
    .where(
      inArray(metrikaGoals.name, [
        "Заказ создан (order_created)",
        "Заказ оплачен (order_paid)",
        "Мастер-класс оплачен (workshop_paid)",
        "Комбо ёлок оплачено (elka_kombo_paid)",
      ]),
    );
  // «Заказ оплачен (order_paid)» → order_paid: в CSV уходит идентификатор цели
  const goalNameById = new Map(
    goalRows.map((row) => [
      row.id,
      /\(([^)]+)\)$/.exec(row.name)?.[1] ?? row.name,
    ]),
  );
  if (!goalRows.length) return result;

  const rows = await db
    .select({
      clientId: metrikaHits.clientId,
      goalIds: metrikaHits.goalIds,
      at: metrikaHits.at,
    })
    .from(metrikaHits)
    .where(
      and(
        inArray(metrikaHits.clientId, clientIds),
        isNotNull(metrikaHits.goalIds),
      ),
    );

  for (const row of rows) {
    if (!row.clientId || !row.goalIds) continue;
    const list = result.get(row.clientId) ?? [];
    for (const id of row.goalIds) {
      const goal = goalNameById.get(id);
      if (goal) list.push({ goal, at: row.at });
    }
    result.set(row.clientId, list);
  }
  return result;
}

// Браузер шлёт order_created в момент оформления, order_paid — когда покупатель
// увидел статус заказа после оплаты (обычно минуты, но бывает и наутро).
const HIT_WINDOW_BEFORE_MS = 60 * 60_000;
const HIT_WINDOW_AFTER_MS = 24 * 60 * 60_000;

/**
 * Чистая фильтрация: убирает конверсии, для которых у того же браузера уже
 * есть хит с этой целью рядом по времени. Сравнение по времени важно: у
 * одного браузера бывает несколько заказов, и цель про первый заказ не
 * должна гасить загрузку второго.
 */
export function filterBrowserDuplicates(
  conversions: OfflineConversion[],
  hits: Map<string, BrowserGoalHit[]>,
): OfflineConversion[] {
  return conversions.filter((conversion) => {
    const list = hits.get(conversion.clientId);
    if (!list) return true;
    const time = conversion.conversionAt.getTime();
    return !list.some(
      (hit) =>
        hit.goal === conversion.goal &&
        hit.at.getTime() >= time - HIT_WINDOW_BEFORE_MS &&
        hit.at.getTime() <= time + HIT_WINDOW_AFTER_MS,
    );
  });
}

/** Оставляет только конверсии, которых браузер ещё не отправлял. */
export async function withoutBrowserDuplicates(
  conversions: OfflineConversion[],
): Promise<OfflineConversion[]> {
  const hits = await browserGoalHits([
    ...new Set(conversions.map((conversion) => conversion.clientId)),
  ]);
  return filterBrowserDuplicates(conversions, hits);
}

/** CSV офлайн-конверсий: заголовок обязателен, DateTime — unix time. */
export function conversionsCsv(conversions: OfflineConversion[]): string {
  const lines = conversions.map((conversion) =>
    [
      conversion.clientId,
      conversion.goal,
      Math.floor(conversion.conversionAt.getTime() / 1000),
      conversion.priceRub.toFixed(2),
      "RUB",
    ].join(","),
  );
  return ["ClientId,Target,DateTime,Price,Currency", ...lines].join("\r\n");
}

const uploadingSchema = z.object({
  uploading: z.looseObject({ id: z.number() }),
});

/** Загружает CSV в Метрику одним файлом, возвращает id загрузки. */
export async function uploadConversionsCsv(csv: string): Promise<number> {
  const form = new FormData();
  form.append("file", new Blob([csv], { type: "text/csv" }), "conversions.csv");
  const res = await metrikaFetch(
    "/offline_conversions/upload?client_id_type=CLIENT_ID&type=BASIC&comment=stariva_orders",
    { method: "POST", body: form },
  );
  const { uploading } = uploadingSchema.parse(await res.json());
  return uploading.id;
}

export interface OfflineConversionsResult {
  /** Конверсии, готовые к отправке после дедупликации. */
  found: number;
  /** Пропущено, потому что браузер уже отправил эту цель. */
  browserDuplicates: number;
  /** Строк ушло в Метрику (0 — загрузки не было). */
  uploaded: number;
  uploadingId?: number;
}

/**
 * Собирает неотправленные конверсии по оплаченным заказам и досылает их
 * в Метрику. Повтор безопасен: отправленное пишется в metrika_offline_uploads.
 */
export async function uploadOfflineConversions(
  now = new Date(),
): Promise<OfflineConversionsResult> {
  const fresh = await collectOfflineConversions(now);
  if (!fresh.length) {
    return { found: 0, browserDuplicates: 0, uploaded: 0 };
  }
  const deduped = await withoutBrowserDuplicates(fresh);
  if (!deduped.length) {
    return {
      found: fresh.length,
      browserDuplicates: fresh.length - deduped.length,
      uploaded: 0,
    };
  }

  const uploadingId = await uploadConversionsCsv(conversionsCsv(deduped));
  await db.insert(metrikaOfflineUploads).values(
    deduped.map((conversion) => ({
      orderKind: conversion.orderKind,
      orderId: conversion.orderId,
      goal: conversion.goal,
      clientId: conversion.clientId,
      conversionAt: conversion.conversionAt,
      price: conversion.priceRub,
      uploadingId,
    })),
  );

  return {
    found: fresh.length,
    browserDuplicates: fresh.length - deduped.length,
    uploaded: deduped.length,
    uploadingId,
  };
}
