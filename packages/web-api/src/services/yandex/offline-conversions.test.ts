import { expect, test } from "bun:test";
import {
  conversionsCsv,
  filterBrowserDuplicates,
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
