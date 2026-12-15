import assert from "node:assert/strict";
import { test } from "node:test";
import { robokassaPaymentMethodLabel } from "./order-meta";

test("Robokassa payment method labels are human-readable", () => {
  assert.equal(robokassaPaymentMethodLabel("YandexPayVipPNR"), "Яндекс Пэй");
  assert.equal(robokassaPaymentMethodLabel("YandexPaySplit"), "Яндекс Сплит");
  assert.equal(robokassaPaymentMethodLabel("YandexSplitPNR"), "Яндекс Сплит");
  assert.equal(robokassaPaymentMethodLabel("BankCardPSR"), "Банковская карта");
  assert.equal(robokassaPaymentMethodLabel("PayButton"), "Платёжная кнопка");
});

test("unknown Robokassa payment method stays visible as received", () => {
  assert.equal(
    robokassaPaymentMethodLabel("NewPaymentMethod"),
    "NewPaymentMethod",
  );
});
