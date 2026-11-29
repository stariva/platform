import { expect, test } from "bun:test";
import {
  dueProductUnpaidReminders,
  PRODUCT_UNPAID_DELAY_MS,
  PRODUCT_UNPAID_MAX_AGE_MS,
  type ProductUnpaidCandidate,
} from "./product-unpaid-schedule";

const now = new Date("2026-11-29T18:00:00Z");

const candidate = (
  overrides: Partial<ProductUnpaidCandidate> = {},
): ProductUnpaidCandidate => ({
  id: crypto.randomUUID(),
  number: 1042,
  status: "awaiting_deposit",
  createdAt: new Date(now.getTime() - PRODUCT_UNPAID_DELAY_MS - 60_000),
  paymentDueAt: new Date(now.getTime() + 2 * 24 * 3600_000),
  amountTotal: 177800,
  amountDelivery: 29900,
  depositAmount: 177800,
  contactEmail: "buyer@example.test",
  ...overrides,
});

test("only full-prepayment orders waiting for payment are due after an hour", () => {
  const due = candidate();
  const partialDeposit = candidate({ depositAmount: 100000 });
  const paidStage = candidate({ status: "in_production" });
  const tooFresh = candidate({
    createdAt: new Date(now.getTime() - PRODUCT_UNPAID_DELAY_MS + 60_000),
  });
  const tooOld = candidate({
    createdAt: new Date(now.getTime() - PRODUCT_UNPAID_MAX_AGE_MS - 60_000),
  });
  const overdue = candidate({
    paymentDueAt: new Date(now.getTime() - 60_000),
  });

  expect(
    dueProductUnpaidReminders(
      [due, partialDeposit, paidStage, tooFresh, tooOld, overdue],
      now,
    ).map((order) => order.id),
  ).toEqual([due.id]);
});
