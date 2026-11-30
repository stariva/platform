import { test } from "bun:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Моки заказов, ФНС и Ozon не должны влиять на другие наборы тестов.
for (const scenario of [
  "kit access is retried before shipment claims",
  "kit access runs even when shipment is already claimed",
  "balance fulfillment retries after shipment failure",
  "item loading failures claim the shipment and notify staff before rethrowing",
  "receipt preparation failures use the same shipment fallback",
  "fallback leaves another worker's shipment alone",
  "Ozon failures reuse the claimed attempt",
  "receipts are still processed when a shipment needs no new attempt",
  "successful shipment remains linked to its attempt",
  "manual delivery orders skip Ozon and are left for the master",
  "a receipt failure on a manual order is not reported as an Ozon failure",
  "a lost master notification on a manual order makes the webhook retry",
  "a lost master notification on an Ozon order is only logged",
  "a balance payment gives the shipment its own id before the master is told",
  "a shipment failure still tells the master and then rethrows",
  "a deposit never touches the shipment",
  "a full prepayment receipt lists the items and delivery rather than a deposit",
  "an old deposit link issues a receipt for the amount actually paid",
  "an overdue made-to-order payment is checked when the order opens",
  "a recorded payment whose stage did not advance is advanced when the order opens",
  "every paid link is checked when the order opens",
  "a payment the master was told about is not applied after the terms are approved again",
  "a refunded payment never advances the stage",
  "a payment refunded before it was recorded is not counted as paid",
  "a late webhook does not revive a payment canceled after a refund",
]) {
  test(scenario, () => {
    const result = spawnSync(
      process.execPath,
      [
        "--no-env-file",
        fileURLToPath(
          new URL("../../../tests/fixtures/order-payment.ts", import.meta.url),
        ),
        scenario,
      ],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}
