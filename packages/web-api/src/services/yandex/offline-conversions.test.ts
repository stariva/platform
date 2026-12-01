import { expect, test } from "bun:test";
import {
  conversionPeriod,
  conversionsCsv,
  filterBrowserDuplicates,
  goalIdentifier,
  hitOrderId,
  isMadeToOrderRequest,
  matchBrowserHits,
  type OfflineConversion,
} from "./offline-conversions";

const conversion = (
  over: Partial<OfflineConversion> = {},
): OfflineConversion => ({
  orderKind: "product",
  orderId: "ord-1",
  goal: "order_paid",
  clientId: "client-1",
  conversionAt: new Date("2026-11-20T12:00:00Z"),
  priceRub: 894,
  ...over,
});

test("CSV: заголовок, unix-время, рубли с копейками", () => {
  const csv = conversionsCsv([
    conversion(),
    conversion({ clientId: "client-2", priceRub: 1490.5 }),
  ]);
  const lines = csv.split("\r\n");
  expect(lines[0]).toBe("ClientId,Target,DateTime,Price,Currency");
  expect(lines[1]).toBe(
    `client-1,order_paid,${Math.floor(new Date("2026-11-20T12:00:00Z").getTime() / 1000)},894.00,RUB`,
  );
  expect(lines[2]).toContain("1490.50,RUB");
});

test("хит браузера рядом по времени гасит серверную конверсию", () => {
  const hits = new Map([
    [
      "client-1",
      [{ goal: "order_paid", at: new Date("2026-11-20T12:20:00Z") }],
    ],
  ]);
  expect(filterBrowserDuplicates([conversion()], hits)).toHaveLength(0);
});

test("хит с другой целью или у другого браузера не гасит", () => {
  const otherGoal = new Map([
    [
      "client-1",
      [{ goal: "order_created", at: new Date("2026-11-20T12:20:00Z") }],
    ],
  ]);
  expect(filterBrowserDuplicates([conversion()], otherGoal)).toHaveLength(1);

  const otherClient = new Map([
    [
      "client-9",
      [{ goal: "order_paid", at: new Date("2026-11-20T12:20:00Z") }],
    ],
  ]);
  expect(filterBrowserDuplicates([conversion()], otherClient)).toHaveLength(1);
});

test("старый хит той же цели не гасит повторную покупку", () => {
  // Первая покупка была неделю назад: хит order_paid от неё не должен
  // гасить серверную конверсию второй покупки.
  const hits = new Map([
    [
      "client-1",
      [{ goal: "order_paid", at: new Date("2026-11-13T12:00:00Z") }],
    ],
  ]);
  expect(filterBrowserDuplicates([conversion()], hits)).toHaveLength(1);
});

test("одна цель браузера гасит только одну из близких покупок", () => {
  // Две оплаты в 12:00 и 12:30, браузер отправил цель только по первой
  const first = conversion({ orderId: "ord-1" });
  const second = conversion({
    orderId: "ord-2",
    conversionAt: new Date("2026-11-20T12:30:00Z"),
  });
  const hits = new Map([
    [
      "client-1",
      [{ goal: "order_paid", at: new Date("2026-11-20T12:02:00Z") }],
    ],
  ]);
  expect(filterBrowserDuplicates([first, second], hits)).toEqual([second]);
});

test("хит без order_id гасит ближайшую по времени покупку", () => {
  // Оплаты мастер-классов в 12:00 и 12:30, браузер отправил цель в 12:31
  const first = conversion({ goal: "workshop_paid", orderId: "ord-1" });
  const second = conversion({
    goal: "workshop_paid",
    orderId: "ord-2",
    conversionAt: new Date("2026-11-20T12:30:00Z"),
  });
  const hits = new Map([
    [
      "client-1",
      [{ goal: "workshop_paid", at: new Date("2026-11-20T12:31:00Z") }],
    ],
  ]);
  expect(filterBrowserDuplicates([first, second], hits)).toEqual([first]);
});

test("хиты без order_id: сначала максимум пар, потом близость", () => {
  // Оплаты в 10:00 и 18:00; хит 17:45 подходит обеим, хит 10:10 следующего дня — только второй
  const first = conversion({
    goal: "workshop_paid",
    orderId: "ord-1",
    conversionAt: new Date("2026-11-20T10:00:00Z"),
  });
  const second = conversion({
    goal: "workshop_paid",
    orderId: "ord-2",
    conversionAt: new Date("2026-11-20T18:00:00Z"),
  });
  const hits = new Map([
    [
      "client-1",
      [
        { goal: "workshop_paid", at: new Date("2026-11-20T17:45:00Z") },
        { goal: "workshop_paid", at: new Date("2026-11-21T10:10:00Z") },
      ],
    ],
  ]);
  expect(filterBrowserDuplicates([first, second], hits)).toEqual([]);
});

test("хиты, погасившие конверсии, не переходят к заказам следующего прогона", () => {
  const paid = (orderId: string, at: string) =>
    conversion({ goal: "workshop_paid", orderId, conversionAt: new Date(at) });
  const a = paid("A", "2026-11-20T19:00:00Z");
  const b = paid("B", "2026-11-20T20:40:00Z");
  const c = paid("C", "2026-11-20T21:25:00Z");
  const all = [
    {
      watchId: "h1",
      goal: "workshop_paid",
      at: new Date("2026-11-20T20:20:00Z"),
    },
    {
      watchId: "h2",
      goal: "workshop_paid",
      at: new Date("2026-11-20T20:41:00Z"),
    },
  ];
  // Первый прогон: в периоде только A и B, оба гасятся
  const first = matchBrowserHits([a, b], new Map([["client-1", all]]));
  expect([...first.keys()]).toEqual([b, a]);
  // Второй прогон: A и B уже записаны, их хиты исключены из выборки
  const consumed = new Set([...first.values()].map((hit) => hit.watchId));
  const rest = all.filter((hit) => !consumed.has(hit.watchId));
  expect(filterBrowserDuplicates([c], new Map([["client-1", rest]]))).toEqual([
    c,
  ]);
});

test("хит с order_id гасит только свой заказ", () => {
  const first = conversion({ orderId: "ord-1" });
  const second = conversion({
    orderId: "ord-2",
    conversionAt: new Date("2026-11-20T12:30:00Z"),
  });
  const hits = new Map([
    [
      "client-1",
      [
        {
          goal: "order_paid",
          at: new Date("2026-11-20T12:31:00Z"),
          orderId: "ord-2",
        },
      ],
    ],
  ]);
  expect(filterBrowserDuplicates([first, second], hits)).toEqual([first]);
});

test("order_id достаётся из параметров цели в хите", () => {
  expect(
    hitOrderId({ params: '[{"order_id":"ord-7","order_price":10}]' }),
  ).toBe("ord-7");
  expect(hitOrderId({ params: [{ order_id: "ord-8" }] })).toBe("ord-8");
  expect(hitOrderId({ params: '[{"slug":"elka"}]' })).toBeUndefined();
  expect(hitOrderId({})).toBeUndefined();
});

test("период: до начала вчерашних суток по Москве, не старше 20 дней", () => {
  // 01:30 по Москве 21.11 — по UTC ещё 20.11
  const now = new Date("2026-11-20T22:30:00Z");
  const { from, to } = conversionPeriod(now);
  // Хиты выгружены по 20.11 по Москве: окно +24 ч конверсии должно в него влезать
  expect(to.toISOString()).toBe("2026-11-19T21:00:00.000Z");
  expect(from.toISOString()).toBe("2026-10-31T22:30:00.000Z");
});

test("цель распознаётся по условию JavaScript-события, а не по названию", () => {
  expect(
    goalIdentifier({
      name: "Оплата товара",
      data: {
        type: "action",
        conditions: [{ type: "exact", url: "order_paid" }],
      },
    }),
  ).toBe("order_paid");
  expect(goalIdentifier({ name: "Заказ оплачен (order_paid)", data: {} })).toBe(
    "order_paid",
  );
  expect(goalIdentifier({ name: "Звонок", data: { type: "call" } })).toBe(
    undefined,
  );
});

test("заявка под заказ отличается от мгновенного заказа", () => {
  const createdAt = new Date("2026-11-20T12:00:00Z");
  expect(
    isMadeToOrderRequest({ kind: "stock", createdAt, approvedAt: null }),
  ).toBe(false);
  expect(
    isMadeToOrderRequest({
      kind: "made_to_order",
      createdAt,
      approvedAt: null,
    }),
  ).toBe(true);
  expect(
    isMadeToOrderRequest({
      kind: "made_to_order",
      createdAt,
      approvedAt: new Date("2026-11-20T12:00:00.020Z"),
    }),
  ).toBe(false);
  expect(
    isMadeToOrderRequest({
      kind: "made_to_order",
      createdAt,
      approvedAt: new Date("2026-11-21T09:00:00Z"),
    }),
  ).toBe(true);
});
