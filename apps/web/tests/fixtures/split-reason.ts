import { mock } from "bun:test";
import assert from "node:assert/strict";

let warning: { splits: { reason?: string }[] } | undefined;
mock.module("@stariva/config", () => ({
  logger: {
    warn: (_event: string, data: typeof warning) => {
      warning = data;
    },
  },
}));
mock.module("../../src/lib/ozon-delivery/auth", () => ({
  getOzonDeliveryToken: async () => "fixture",
  invalidateOzonDeliveryToken: () => {},
  isOzonDeliveryConfigured: () => true,
}));
const { checkout } = await import("../../src/lib/ozon-delivery/client");
let splitReason: string | undefined = "UNSPECIFIED";
let methodReason: string | undefined = "OUT_OF_STOCK";
let deliveryType: "PVZ" | "POSTAMAT" = "PVZ";
let warehouseId = 0;
let timeslotMode: "full" | "missing" | "null" = "full";
const timeslot = {
  timeslot_id: 10,
  logistic_date_range: {
    from: "2026-12-01T00:00:00Z",
    to: "2026-12-02T00:00:00Z",
  },
};
globalThis.fetch = mock(async () =>
  Response.json({
    splits: [
      {
        delivery_schema: "FBS",
        warehouse_id: warehouseId,
        commissions: { total: { amount: "300.00", currency: "RUB" } },
        items: [{ sku: 123, quantity: 1 }],
        unavailable_reason: splitReason,
        delivery_method: {
          id: 1,
          delivery_type: deliveryType,
          timeslots:
            timeslotMode === "full"
              ? [timeslot]
              : timeslotMode === "null"
                ? null
                : undefined,
          unavailable_reason: methodReason,
        },
      },
    ],
  }),
) as unknown as typeof fetch;
const request = {
  buyerPhone: "+79991234567",
  delivery: { method: "pickup" as const, pointId: "1" },
  items: [{ sku: 123, quantity: 1 }],
};
for (const [split, method, expected] of [
  ["UNSPECIFIED", "OUT_OF_STOCK", "OUT_OF_STOCK"],
  ["BLOCKED", "OUT_OF_STOCK", "BLOCKED"],
  [undefined, "OUT_OF_STOCK", "OUT_OF_STOCK"],
  ["UNSPECIFIED", "UNSPECIFIED", undefined],
]) {
  splitReason = split;
  methodReason = method;
  assert.equal((await checkout(request)).available, false);
  assert.equal(warning?.splits[0]?.reason, expected);
}

// Полный POSTAMAT split тоже нельзя предложить: заказ Ozon требует таймслот.
splitReason = "UNSPECIFIED";
methodReason = "UNSPECIFIED";
warehouseId = 1;
deliveryType = "POSTAMAT";
const postamat = await checkout(request);
assert.equal(postamat.available, false);
assert.match(postamat.reason ?? "", /постамат/i);
assert.deepEqual(postamat.splits, []);

// Отсутствующий timeslots — недоступный split, а не infrastructure-сбой,
// из-за которого checkout-services подменил бы доставку бесплатной ручной.
timeslotMode = "missing";
const postamatWithoutTimeslot = await checkout(request);
assert.equal(postamatWithoutTimeslot.available, false);
assert.match(postamatWithoutTimeslot.reason ?? "", /постамат/i);

timeslotMode = "null";
const postamatWithNullTimeslot = await checkout(request);
assert.equal(postamatWithNullTimeslot.available, false);
assert.match(postamatWithNullTimeslot.reason ?? "", /постамат/i);
