import {
  and,
  db,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  notInArray,
  or,
  sql,
  withDbRetry,
} from "@stariva/db";
import {
  metrikaGoals,
  metrikaHits,
  metrikaOfflineUploads,
  orders,
  productOrders,
} from "@stariva/db/schema";
import { z } from "zod";
import { moscowDate } from "./common";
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
 *    Строки резервируются до отправки файла, поэтому повтор задания после
 *    сбоя не шлёт уже принятое Метрикой. Файл, в котором Метрика не привязала
 *    ни одного посетителя (LINKAGE_FAILURE), возвращается в очередь.
 * 2. Проверка по выгруженным хитам Метрики: если браузер сам успел отправить
 *    эту цель, серверную не шлём — в кампаниях с оплатой за конверсию дубль
 *    это лишнее списание. Хиты выгружаются по вчерашний день по Москве,
 *    поэтому конверсию берём, только когда всё её окно поиска хита уже
 *    выгружено (см. conversionPeriod).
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

// Браузер шлёт order_created в момент оформления, order_paid — когда покупатель
// увидел статус заказа после оплаты (обычно минуты, но бывает и наутро).
const HIT_WINDOW_BEFORE_MS = 60 * 60_000;
const HIT_WINDOW_AFTER_MS = 24 * 60 * 60_000;
// Метрика привязывает офлайн-конверсии к визитам за 21 день до загрузки;
// день запаса — на разницу во времени между сбором и загрузкой.
const LOOKBACK_MS = 20 * 24 * 60 * 60_000;

/**
 * Моменты конверсий, которые можно отправлять: не старше периода привязки
 * Метрики и не позже, чем за окно поиска хита до начала сегодняшнего дня по
 * Москве. Хиты выгружены по вчерашний день включительно, и для более поздней
 * конверсии браузерная цель могла прийти уже сегодня — её ещё не видно.
 */
export function conversionPeriod(now = new Date()): { from: Date; to: Date } {
  const startOfToday = new Date(`${moscowDate(now)}T00:00:00+03:00`);
  return {
    from: new Date(now.getTime() - LOOKBACK_MS),
    to: new Date(startOfToday.getTime() - HIT_WINDOW_AFTER_MS),
  };
}

const REVERSED_STATUSES = new Set(["refunded", "canceled"]);

/** Конверсии по всем заказам с ClientID, которых ещё нет в загрузках. */
export async function collectOfflineConversions(
  now = new Date(),
): Promise<OfflineConversion[]> {
  const { from, to } = conversionPeriod(now);
  const inPeriod = (at: Date | null): at is Date =>
    at !== null && at >= from && at < to;

  const already = () =>
    db
      .select({
        orderKind: metrikaOfflineUploads.orderKind,
        orderId: metrikaOfflineUploads.orderId,
        goal: metrikaOfflineUploads.goal,
      })
      .from(metrikaOfflineUploads)
      .where(gte(metrikaOfflineUploads.conversionAt, from));

  const workshopRows = await withDbRetry(() =>
    db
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
          // Бесплатный доступ к уроку из оплаченного набора — не покупка
          gt(orders.amount, 0),
          gte(orders.paidAt, from),
          lt(orders.paidAt, to),
          isNotNull(sql`${orders.visitor}->>'ymClientId'`),
        ),
      ),
  );

  const productRows = await withDbRetry(() =>
    db
      .select({
        id: productOrders.id,
        status: productOrders.status,
        requestedAt: productOrders.requestedAt,
        amountTotal: productOrders.amountTotal,
        createdAt: productOrders.createdAt,
        paidAt: productOrders.paidAt,
        clientId: sql<string>`${productOrders.visitor}->>'ymClientId'`,
      })
      .from(productOrders)
      .where(
        and(
          or(
            and(
              gte(productOrders.createdAt, from),
              lt(productOrders.createdAt, to),
            ),
            and(gte(productOrders.paidAt, from), lt(productOrders.paidAt, to)),
          ),
          isNotNull(sql`${productOrders.visitor}->>'ymClientId'`),
        ),
      ),
  );

  const uploaded = new Set(
    (await withDbRetry(already)).map(
      (row) => `${row.orderKind}:${row.orderId}:${row.goal}`,
    ),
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
    // Заявка под заказ — не оформленный заказ: браузер шлёт для неё
    // made_to_order_request, а оплату по ней учитывает order_paid
    if (
      row.requestedAt === null &&
      inPeriod(row.createdAt) &&
      !uploaded.has(`product:${row.id}:order_created`)
    )
      fresh.push(created);

    // Возвращённый или отменённый после оплаты заказ (деньги возвращаются
    // вручную) — не конверсия, даже если оплата когда-то прошла.
    if (inPeriod(row.paidAt) && !REVERSED_STATUSES.has(row.status)) {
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
  /** watch_id хита: им фиксируется, что хит уже погасил конверсию. */
  watchId?: string;
  goal: string;
  at: Date;
  /** order_id из параметров цели, если браузер его передал. */
  orderId?: string;
}

/** order_id из параметров цели в хите Logs API (ym:pv:params). */
export function hitOrderId(data: Record<string, unknown>): string | undefined {
  const params = data.params;
  if (params === undefined || params === null) return undefined;
  const text = typeof params === "string" ? params : JSON.stringify(params);
  return /\\?"order_id\\?"\s*:\s*\\?"?([\w-]+)/.exec(text)?.[1];
}

/** Цели, которые уходят офлайн-конверсиями и сверяются с браузерными хитами. */
const OFFLINE_GOALS = new Set([
  "order_created",
  "order_paid",
  "workshop_paid",
  ...Object.values(BUNDLE_GOALS),
]);

/**
 * Идентификатор JavaScript-события цели — его шлёт браузер в reachGoal и
 * ждёт CSV. Берётся из условия цели, а не из названия: название оператор
 * может поменять. Для старых записей без условий — «Название (order_paid)».
 */
export function goalIdentifier(goal: {
  name: string;
  data: Record<string, unknown>;
}): string | undefined {
  const conditions = goal.data.conditions;
  if (goal.data.type === "action" && Array.isArray(conditions)) {
    for (const condition of conditions) {
      const url = (condition as { url?: unknown } | null)?.url;
      if (typeof url === "string" && url) return url;
    }
  }
  return /\(([^)]+)\)$/.exec(goal.name)?.[1];
}

/** Хиты с целями заказов по этим браузерам: clientId → моменты достижения целей. */
async function browserGoalHits(
  clientIds: string[],
  since: Date,
): Promise<Map<string, BrowserGoalHit[]>> {
  const result = new Map<string, BrowserGoalHit[]>();
  if (!clientIds.length) return result;

  const goalRows = await withDbRetry(() =>
    db
      .select({
        id: metrikaGoals.id,
        name: metrikaGoals.name,
        data: metrikaGoals.data,
      })
      .from(metrikaGoals),
  );
  const goalNameById = new Map<number, string>();
  for (const row of goalRows) {
    const goal = goalIdentifier(row);
    if (goal && OFFLINE_GOALS.has(goal)) goalNameById.set(row.id, goal);
  }
  if (!goalNameById.size) return result;

  const rows = await withDbRetry(() =>
    db
      .select({
        watchId: metrikaHits.watchId,
        clientId: metrikaHits.clientId,
        goalIds: metrikaHits.goalIds,
        at: metrikaHits.at,
        data: metrikaHits.data,
      })
      .from(metrikaHits)
      .where(
        and(
          inArray(metrikaHits.clientId, clientIds),
          isNotNull(metrikaHits.goalIds),
          gte(metrikaHits.at, since),
          // Хиты, уже погасившие конверсию в прошлых прогонах, второй раз не считаются
          sql`not exists (select 1 from ${metrikaOfflineUploads} where ${metrikaOfflineUploads.browserHitId} = ${metrikaHits.watchId})`,
        ),
      ),
  );

  for (const row of rows) {
    if (!row.clientId || !row.goalIds) continue;
    const list = result.get(row.clientId) ?? [];
    const orderId = hitOrderId(row.data);
    for (const id of row.goalIds) {
      const goal = goalNameById.get(id);
      if (goal)
        list.push({
          watchId: row.watchId,
          goal,
          at: row.at,
          ...(orderId ? { orderId } : {}),
        });
    }
    result.set(row.clientId, list);
  }
  return result;
}

/**
 * Сопоставляет хиты без order_id с конверсиями одного клиента и цели:
 * сначала максимум пар, затем минимальная суммарная разница во времени.
 * Окна у всех конверсий одинаковой длины, поэтому оптимум есть среди
 * непересекающихся пар упорядоченных списков — его находит ДП.
 */
function matchByTime(
  conversions: OfflineConversion[],
  hits: BrowserGoalHit[],
): [OfflineConversion, BrowserGoalHit][] {
  const cs = [...conversions].sort(
    (a, b) => a.conversionAt.getTime() - b.conversionAt.getTime(),
  );
  const hs = [...hits].sort((a, b) => a.at.getTime() - b.at.getTime());
  const gap = (i: number, j: number): number | undefined => {
    const time = (cs[i] as OfflineConversion).conversionAt.getTime();
    const at = (hs[j] as BrowserGoalHit).at.getTime();
    if (at < time - HIT_WINDOW_BEFORE_MS || at > time + HIT_WINDOW_AFTER_MS)
      return undefined;
    return Math.abs(at - time);
  };
  type Cell = { count: number; cost: number };
  const better = (a: Cell, b: Cell) =>
    a.count > b.count || (a.count === b.count && a.cost < b.cost);
  const dp: Cell[][] = Array.from({ length: cs.length + 1 }, () =>
    Array.from({ length: hs.length + 1 }, () => ({ count: 0, cost: 0 })),
  );
  const at = (i: number, j: number) => (dp[i] as Cell[])[j] as Cell;
  for (let i = 1; i <= cs.length; i++) {
    for (let j = 1; j <= hs.length; j++) {
      let best = better(at(i - 1, j), at(i, j - 1))
        ? at(i - 1, j)
        : at(i, j - 1);
      const g = gap(i - 1, j - 1);
      if (g !== undefined) {
        const prev = at(i - 1, j - 1);
        const paired = { count: prev.count + 1, cost: prev.cost + g };
        if (better(paired, best)) best = paired;
      }
      (dp[i] as Cell[])[j] = best;
    }
  }
  const matched: [OfflineConversion, BrowserGoalHit][] = [];
  let i = cs.length;
  let j = hs.length;
  while (i > 0 && j > 0) {
    const cell = at(i, j);
    const g = gap(i - 1, j - 1);
    const prev = at(i - 1, j - 1);
    if (
      g !== undefined &&
      cell.count === prev.count + 1 &&
      cell.cost === prev.cost + g
    ) {
      matched.push([
        cs[i - 1] as OfflineConversion,
        hs[j - 1] as BrowserGoalHit,
      ]);
      i--;
      j--;
    } else if (cell === at(i - 1, j)) i--;
    else j--;
  }
  return matched;
}

/**
 * Чистая фильтрация: убирает конверсии, для которых браузер сам отправил цель.
 * Хит гасит не больше одной конверсии: у одного браузера бывает несколько
 * заказов, и цель про один заказ не должна скрывать другой. Хит с order_id
 * гасит только свой заказ; хит без номера — ближайшую по времени конверсию
 * с той же целью в окне −1 ч/+24 ч.
 */
export function matchBrowserHits(
  conversions: OfflineConversion[],
  hits: Map<string, BrowserGoalHit[]>,
): Map<OfflineConversion, BrowserGoalHit> {
  const matched = new Map<OfflineConversion, BrowserGoalHit>();
  const used = new Set<BrowserGoalHit>();

  for (const conversion of conversions) {
    const hit = hits
      .get(conversion.clientId)
      ?.find(
        (candidate) =>
          !used.has(candidate) &&
          candidate.goal === conversion.goal &&
          candidate.orderId === conversion.orderId,
      );
    if (!hit) continue;
    used.add(hit);
    matched.set(conversion, hit);
  }

  const groups = new Map<string, OfflineConversion[]>();
  for (const conversion of conversions) {
    if (matched.has(conversion)) continue;
    const key = `${conversion.clientId}\u0000${conversion.goal}`;
    groups.set(key, [...(groups.get(key) ?? []), conversion]);
  }
  for (const group of groups.values()) {
    const first = group[0] as OfflineConversion;
    const free = (hits.get(first.clientId) ?? []).filter(
      (hit) =>
        !used.has(hit) && hit.orderId === undefined && hit.goal === first.goal,
    );
    for (const [conversion, hit] of matchByTime(group, free)) {
      matched.set(conversion, hit);
    }
  }

  return matched;
}

export function filterBrowserDuplicates(
  conversions: OfflineConversion[],
  hits: Map<string, BrowserGoalHit[]>,
): OfflineConversion[] {
  const matched = matchBrowserHits(conversions, hits);
  return conversions.filter((conversion) => !matched.has(conversion));
}

/** Конверсии, для которых браузер уже отправил цель, — с погасившими их хитами. */
export async function browserMatches(
  conversions: OfflineConversion[],
): Promise<Map<OfflineConversion, BrowserGoalHit>> {
  if (!conversions.length) return new Map();
  const earliest = Math.min(
    ...conversions.map((conversion) => conversion.conversionAt.getTime()),
  );
  const hits = await browserGoalHits(
    [...new Set(conversions.map((conversion) => conversion.clientId))],
    new Date(earliest - HIT_WINDOW_BEFORE_MS),
  );
  return matchBrowserHits(conversions, hits);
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

const uploadingStatusSchema = z.object({
  uploading: z.looseObject({ status: z.string() }),
});

/** Конверсию отправил сам браузер, в Метрику сервером она не уходит. */
const BROWSER_STATUS = "BROWSER";
/** Итоговые статусы загрузки; остальные (PREPARED … MATCHED) — ещё в работе. */
const DONE_STATUSES = ["PROCESSED", "LINKAGE_FAILURE"];

async function uploadingStatus(uploadingId: number): Promise<string> {
  const res = await metrikaFetch(
    `/offline_conversions/uploading/${uploadingId}`,
  );
  return uploadingStatusSchema.parse(await res.json()).uploading.status;
}

/**
 * Сверяет статусы прошлых загрузок. Если Метрика не привязала ни одной строки
 * файла, строки удаляются и уходят в следующую загрузку, пока конверсия не
 * старше периода привязки. Возвращает число строк, вернувшихся в очередь.
 */
async function reconcileUploads(now: Date): Promise<number> {
  const pending = await withDbRetry(() =>
    db
      .selectDistinct({ uploadingId: metrikaOfflineUploads.uploadingId })
      .from(metrikaOfflineUploads)
      .where(
        and(
          isNotNull(metrikaOfflineUploads.uploadingId),
          or(
            isNull(metrikaOfflineUploads.status),
            notInArray(metrikaOfflineUploads.status, DONE_STATUSES),
          ),
          gte(
            metrikaOfflineUploads.uploadedAt,
            new Date(now.getTime() - LOOKBACK_MS),
          ),
        ),
      ),
  );

  let requeued = 0;
  for (const { uploadingId } of pending) {
    if (uploadingId === null) continue;
    const status = await uploadingStatus(uploadingId);
    if (status === "LINKAGE_FAILURE") {
      const removed = await withDbRetry(() =>
        db
          .delete(metrikaOfflineUploads)
          .where(eq(metrikaOfflineUploads.uploadingId, uploadingId))
          .returning({ id: metrikaOfflineUploads.id }),
      );
      requeued += removed.length;
    } else {
      await withDbRetry(() =>
        db
          .update(metrikaOfflineUploads)
          .set({ status })
          .where(eq(metrikaOfflineUploads.uploadingId, uploadingId)),
      );
    }
  }
  return requeued;
}

/** Ответ Метрики с HTTP-ошибкой: файл точно не принят, резерв можно снять. */
const isRejectedRequest = (error: unknown) =>
  error instanceof Error && error.message.startsWith("metrika_request_failed_");

const conversionKey = (row: {
  orderKind: string;
  orderId: string;
  goal: string;
}) => `${row.orderKind}:${row.orderId}:${row.goal}`;

export interface OfflineConversionsResult {
  /** Конверсии, готовые к отправке после дедупликации. */
  found: number;
  /** Пропущено, потому что браузер уже отправил эту цель. */
  browserDuplicates: number;
  /** Строк ушло в Метрику (0 — загрузки не было). */
  uploaded: number;
  /** Строк прошлых загрузок, которые Метрика не привязала и которые ушли заново. */
  requeued: number;
  uploadingId?: number;
}

/**
 * Собирает неотправленные конверсии по оплаченным заказам и досылает их
 * в Метрику. Повтор безопасен: строки резервируются в metrika_offline_uploads
 * до отправки файла. Если неясно, принят ли файл (обрыв связи, сбой базы
 * после ответа), резерв остаётся: потерять конверсию дешевле, чем оплатить
 * дубль в CPA-кампании.
 */
export async function uploadOfflineConversions(
  now = new Date(),
): Promise<OfflineConversionsResult> {
  const requeued = await reconcileUploads(now);
  const fresh = await collectOfflineConversions(now);
  if (!fresh.length) {
    return { found: 0, browserDuplicates: 0, uploaded: 0, requeued };
  }
  const matches = await browserMatches(fresh);
  // Погашенные браузером конверсии фиксируются вместе с хитом: при сдвиге
  // периода новые заказы не перетянут на себя уже использованные хиты
  if (matches.size) {
    await withDbRetry(() =>
      db
        .insert(metrikaOfflineUploads)
        .values(
          [...matches].map(([conversion, hit]) => ({
            orderKind: conversion.orderKind,
            orderId: conversion.orderId,
            goal: conversion.goal,
            clientId: conversion.clientId,
            conversionAt: conversion.conversionAt,
            price: conversion.priceRub,
            status: BROWSER_STATUS,
            browserHitId: hit.watchId ?? null,
          })),
        )
        .onConflictDoNothing(),
    );
  }
  const deduped = fresh.filter((conversion) => !matches.has(conversion));
  const summary = {
    found: fresh.length,
    browserDuplicates: fresh.length - deduped.length,
    requeued,
  };
  if (!deduped.length) return { ...summary, uploaded: 0 };

  const claimed = await withDbRetry(() =>
    db
      .insert(metrikaOfflineUploads)
      .values(
        deduped.map((conversion) => ({
          orderKind: conversion.orderKind,
          orderId: conversion.orderId,
          goal: conversion.goal,
          clientId: conversion.clientId,
          conversionAt: conversion.conversionAt,
          price: conversion.priceRub,
        })),
      )
      .onConflictDoNothing()
      .returning({
        id: metrikaOfflineUploads.id,
        orderKind: metrikaOfflineUploads.orderKind,
        orderId: metrikaOfflineUploads.orderId,
        goal: metrikaOfflineUploads.goal,
      }),
  );
  // Параллельный прогон уже забрал эти строки
  if (!claimed.length) return { ...summary, uploaded: 0 };
  const claimedKeys = new Set(claimed.map(conversionKey));
  const batch = deduped.filter((conversion) =>
    claimedKeys.has(conversionKey(conversion)),
  );
  const claimedIds = claimed.map((row) => row.id);

  let uploadingId: number;
  try {
    uploadingId = await uploadConversionsCsv(conversionsCsv(batch));
  } catch (error) {
    if (isRejectedRequest(error)) {
      await withDbRetry(() =>
        db
          .delete(metrikaOfflineUploads)
          .where(inArray(metrikaOfflineUploads.id, claimedIds)),
      );
    }
    throw error;
  }
  await withDbRetry(() =>
    db
      .update(metrikaOfflineUploads)
      .set({ uploadingId })
      .where(inArray(metrikaOfflineUploads.id, claimedIds)),
  );

  return { ...summary, uploaded: batch.length, uploadingId };
}
