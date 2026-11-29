import assert from "node:assert/strict";
import { test } from "node:test";
import {
  excludePostamatsFromSelection,
  normalizeDbPickupPoint,
} from "./pickup-points-cache";

const baseRow = {
  id: "1011000000123456",
  name: "Пункт Ozon",
  address: "Россия, Москва, Тверская улица, 7",
  city: "Москва",
  lat: 55.757,
  lon: 37.612,
  workingHours: [
    {
      date: "2026-09-27T21:00:00Z",
      periods: [
        { min: { hours: 10, minutes: 0 }, max: { hours: 21, minutes: 0 } },
      ],
    },
  ],
  meta: {
    type: "ПВЗ",
    description: "Вход со двора",
    addressDetails: {
      city: "Москва",
      region: "Москва",
      street: "Тверская улица",
      house: "7",
    },
    holidays: [{ begin: "2026-10-03T00:00:00Z", end: "2026-10-05T00:00:00Z" }],
    images: ["https://cdn1.ozone.ru/s3/pvz/1.jpg"],
    rating: 4.87,
    storageDays: 7,
  },
  isActive: true,
  syncedAt: new Date("2026-11-29T00:00:00Z"),
};

test("database pickup point row becomes storefront point details", () => {
  const point = normalizeDbPickupPoint(baseRow);
  assert.ok(point);
  assert.equal(point.id, baseRow.id);
  assert.equal(point.title, "Тверская улица, 7");
  assert.equal(point.locality, "Москва");
  assert.equal(point.kind, "pvz");
  assert.equal(point.description, "Вход со двора");
  assert.equal(point.rating, 4.87);
  assert.equal(point.storageDays, 7);
  assert.equal(point.imageUrl, "https://cdn1.ozone.ru/s3/pvz/1.jpg");
  assert.deepEqual(point.schedule, [
    { date: "2026-09-28", periods: [{ open: "10:00", close: "21:00" }] },
  ]);
  assert.deepEqual(point.holidays, [{ from: "2026-10-03", to: "2026-10-05" }]);
});

test("database row without structured address parts falls back to full address", () => {
  const point = normalizeDbPickupPoint({
    ...baseRow,
    address: "Россия, 420111, Казань, ул. Баумана, 1",
    city: "Казань",
    meta: { type: "Постамат" },
  });
  assert.equal(point?.title, "ул. Баумана, 1");
  assert.equal(point?.kind, "postamat");
});

test("database row with unsafe id is dropped", () => {
  assert.equal(
    normalizeDbPickupPoint({ ...baseRow, id: "not-a-number" }),
    null,
  );
});

test("new point selection hides postamats but keeps them available by id", () => {
  const pvz = normalizeDbPickupPoint(baseRow);
  const postamat = normalizeDbPickupPoint({
    ...baseRow,
    id: "1011000000123457",
    name: "Постамат Ozon",
    meta: { type: "Постамат" },
  });
  assert.ok(pvz);
  assert.ok(postamat);

  const selection = excludePostamatsFromSelection({
    points: [pvz, postamat],
    unavailable: ["closed"],
  });
  assert.deepEqual(
    selection.points.map((point) => point.id),
    [pvz.id],
  );
  assert.deepEqual(
    selection.unavailable.sort(),
    [postamat.id, "closed"].sort(),
  );

  // Поиск по id для уже созданных заказов не фильтруется.
  assert.equal(
    normalizeDbPickupPoint({
      ...baseRow,
      id: postamat.id,
      meta: { type: "Постамат" },
    })?.kind,
    "postamat",
  );
});
