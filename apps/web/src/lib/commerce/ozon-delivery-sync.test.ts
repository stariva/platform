import { test } from "bun:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Моки заказов и Ozon не должны влиять на другие наборы тестов.
for (const scenario of [
  "a stock posting in delivery moves the order to shipped and emails the buyer",
  "a mixed order reads the Ozon warehouse posting through the FBO API",
  "an FBO-only order is read through the FBO API first",
  "the seller substatus moves a shipped order to ready for pickup",
  "a made-to-order posting at the delivery point moves the order to ready for pickup",
  "the order is delivered only after every posting is delivered",
  "one unmoved posting keeps the whole order out of the pickup point",
  "an Ozon failure leaves the order for the next sweep",
  "an unconfigured seller API is reported and its orders are not checked",
]) {
  test(scenario, () => {
    const result = spawnSync(
      process.execPath,
      [
        "--no-env-file",
        fileURLToPath(
          new URL(
            "../../../tests/fixtures/ozon-delivery-sync.ts",
            import.meta.url,
          ),
        ),
        scenario,
      ],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
}
