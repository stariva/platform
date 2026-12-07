import { test } from "bun:test";
import assert from "node:assert/strict";
import {
  isOrderActive,
  madeToOrderHint,
  orderProgress,
  orderStatusLabel,
  orderStatusTone,
  paymentReturnState,
  stockOrderHint,
} from "./order-status";

test("the deposit hint never asks for a pickup point, the finished product does until the delivery is priced", () => {
  assert.doesNotMatch(
    madeToOrderHint("awaiting_deposit", false) ?? "",
    /пункт выдачи/i,
  );
  // Пункт нужен только готовому изделию и только пока доставка не посчитана
  assert.match(
    madeToOrderHint("awaiting_balance", true) ?? "",
    /Выберите пункт выдачи Ozon/,
  );
  assert.doesNotMatch(
    madeToOrderHint("awaiting_balance", false) ?? "",
    /Выберите пункт/,
  );
  assert.equal(
    madeToOrderHint("in_production", true),
    madeToOrderHint("in_production", false),
  );
});

test("the instant order deposit hint describes full payment without a later balance", () => {
  const hint = madeToOrderHint("awaiting_deposit", false, true) ?? "";
  assert.match(hint, /полной оплаты/);
  assert.match(hint, /доплаты не будет/);
  assert.doesNotMatch(hint, /предоплату 50%/);
});

test("the pickup hint mentions the Ozon barcode only for Ozon shipments", () => {
  assert.match(
    stockOrderHint("ready_for_pickup", true) ?? "",
    /в приложении Ozon/,
  );
  assert.match(
    madeToOrderHint("ready_for_pickup", false, false, true) ?? "",
    /в приложении Ozon/,
  );
  for (const hint of [
    stockOrderHint("ready_for_pickup", false),
    madeToOrderHint("ready_for_pickup", false, false, false),
  ]) {
    assert.match(hint ?? "", /пункте выдачи/);
    assert.doesNotMatch(hint ?? "", /Ozon/);
  }
});

const returned = (
  kind: "stock" | "made_to_order",
  status: string,
  extra: Partial<Parameters<typeof paymentReturnState>[0]> = {},
) =>
  paymentReturnState({
    kind,
    status,
    paid: false,
    paymentStep: null,
    paymentOverdue: false,
    ...extra,
  });

test("возврат с оплаты: зачтённая оплата подтверждена", () => {
  assert.equal(returned("stock", "paid", { paid: true }), "confirmed");
  // Оплаченный заказ из наличия тут же уходит в сборку Ozon
  assert.equal(returned("stock", "fulfilling", { paid: true }), "confirmed");
  assert.equal(returned("made_to_order", "in_production"), "confirmed");
  assert.equal(
    returned("made_to_order", "ready_to_ship", { paid: true }),
    "confirmed",
  );
});

test("возврат с оплаты: заказ ещё ждёт оплату — проверяем, а не радуемся", () => {
  assert.equal(returned("stock", "pending"), "checking");
  assert.equal(
    returned("made_to_order", "awaiting_deposit", {
      paymentStep: { type: "deposit", amount: 250000 },
    }),
    "checking",
  );
  assert.equal(
    returned("made_to_order", "awaiting_balance", { paymentOverdue: true }),
    "checking",
  );
});

test("возврат с оплаты: отменённый платёж и старая ссылка", () => {
  assert.equal(returned("stock", "canceled"), "failed");
  assert.equal(returned("stock", "delivered", { paid: true }), null);
  assert.equal(returned("made_to_order", "canceled"), null);
});

test("мастер-класс без шкалы этапов", () => {
  assert.equal(orderProgress("workshop", "paid"), null);
});

test("готовое изделие проходит шесть этапов", () => {
  assert.deepEqual(orderProgress("stock", "fulfilling"), {
    steps: [
      "Оформлен",
      "Оплачен",
      "Собирается",
      "В пути",
      "В пункте выдачи",
      "Получен",
    ],
    reached: 2,
  });
  assert.equal(orderProgress("stock", "ready_for_pickup")?.reached, 4);
  assert.equal(orderProgress("stock", "delivered")?.reached, 5);
  // Ручная обработка для покупателя — тот же этап, что и обычная оплата
  assert.equal(orderProgress("stock", "ozon_order_failed")?.reached, 1);
});

test("под заказ: полностью оплаченный ждёт отправки на этапе «Готов»", () => {
  const progress = orderProgress("made_to_order", "ready_to_ship");
  assert.equal(progress?.steps[progress.reached], "Готов");
});

test("отменённый и отклонённый заказ без шкалы", () => {
  assert.equal(orderProgress("stock", "canceled"), null);
  assert.equal(orderProgress("made_to_order", "declined"), null);
});

test("ожидание оплаты требует внимания покупателя", () => {
  assert.equal(orderStatusTone("stock", "pending"), "attention");
  assert.equal(
    orderStatusTone("made_to_order", "awaiting_balance"),
    "attention",
  );
  assert.equal(orderStatusTone("made_to_order", "in_production"), "progress");
});

test("оплаченный мастер-класс завершён, оплаченное изделие — ещё в работе", () => {
  assert.equal(orderStatusTone("workshop", "paid"), "success");
  assert.equal(isOrderActive("workshop", "paid"), false);
  assert.equal(isOrderActive("stock", "paid"), true);
  assert.equal(isOrderActive("stock", "delivered"), false);
  assert.equal(isOrderActive("made_to_order", "declined"), false);
});

test("подпись статуса зависит от вида заказа", () => {
  assert.equal(orderStatusLabel("workshop", "paid"), "Доступ открыт");
  assert.equal(orderStatusLabel("stock", "paid"), "Оплачен");
  assert.equal(orderStatusLabel("stock", "unknown_status"), "unknown_status");
});
