import { expect, test } from "bun:test";
import { render } from "@react-email/components";

import StarivaOrderEmail from "./emails/stariva-order";
import { buildOrderStatusEmail } from "./order-email";

const approvedAt = new Date("2026-10-13T09:00:00Z");
const order = {
  id: "order-1",
  number: 1042,
  status: "awaiting_deposit",
  amountTotal: 640000,
  amountDelivery: 40000,
  depositAmount: 300000,
  leadTime: "2–3 недели",
  paymentDueAt: new Date("2026-10-16T09:00:00Z"),
  approvedAt,
  trackingNumber: null as string | null,
  declineReason: null,
  checkoutSnapshot: null as unknown,
  ozonPostingNumbers: null as string[] | null,
  deliveryPointId: null as string | null,
};
const send = (
  overrides: Partial<typeof order>,
  to: string | null = "b@x.test",
) =>
  buildOrderStatusEmail({
    order: { ...order, ...overrides },
    items: [{ name: "Ёлка", quantity: 1, image: null }],
    to,
    siteUrl: "https://stariva.ru/",
  });

test("writes about a deposit with the amount and the order link", () => {
  const email = send({});
  if (!email) throw new Error("expected an email");
  expect(email.to).toEqual(["b@x.test"]);
  expect(email.subject).toBe(
    "Заказ №1042 согласован: внесите предоплату — Stariva",
  );
  expect(email.props.orderUrl).toBe("https://stariva.ru/order/order-1");
  expect(email.props.paymentDueLabel).toBe("16 октября");
  // Новое одобрение после возврата на согласование — новое письмо
  expect(email.idempotencyKey).toBe(
    `order:order-1:awaiting_deposit:${approvedAt.getTime()}`,
  );
});

test("the deposit letter does not ask for a pickup point", () => {
  const email = send({});
  expect(email?.props.deliveryQuoteNeeded).toBe(false);
  expect(email?.props.status).toBe("awaiting_deposit");
});

test("a fully prepaid order waiting for payment does not mention a 50% deposit", async () => {
  const email = send({ depositAmount: order.amountTotal });
  if (!email) throw new Error("expected an email");
  expect(email.subject).toBe("Заказ №1042 ждёт оплаты — Stariva");
  const html = await render(StarivaOrderEmail(email.props));
  expect(html).toContain("Заказ ждёт оплаты");
  expect(html).toContain("доплата не понадобится");
  expect(html).toContain("К оплате");
  expect(html).not.toContain("предоплату 50%");
  expect(html).not.toContain("Внесите предоплату");
});

test("a fully prepaid order in production does not mention a deposit or a later balance", async () => {
  const email = send({
    status: "in_production",
    depositAmount: order.amountTotal,
  });
  if (!email) throw new Error("expected an email");
  expect(email.subject).toBe("Заказ №1042 оплачен полностью — Stariva");
  const html = await render(StarivaOrderEmail(email.props));
  expect(html).toContain("Доплата не понадобится");
  expect(html).not.toContain(
    "Когда оно будет готово, придёт письмо с доплатой",
  );
  expect(html).not.toContain("Предоплата");
});

test("a finished product asks to pick a pickup point only while the delivery is not priced", () => {
  const parcel = { weightGrams: 800, lengthCm: 60, widthCm: 30, heightCm: 20 };
  const finished = { status: "awaiting_balance", amountDelivery: 0 };

  // Мастер указала посылку, покупатель ещё не выбрал пункт
  expect(
    send({ ...finished, checkoutSnapshot: { parcel, priceKopecks: null } })
      ?.props.deliveryQuoteNeeded,
  ).toBe(true);
  // Доставка посчитана — просим только оплатить
  expect(
    send({ ...finished, checkoutSnapshot: { parcel, priceKopecks: 45000 } })
      ?.props.deliveryQuoteNeeded,
  ).toBe(false);
  // Ручная доплата: расчёта нет вовсе, доставка названа мастером
  expect(
    send({ ...finished, amountDelivery: 45000 })?.props.deliveryQuoteNeeded,
  ).toBe(false);
  // Другой статус с тем же снимком — не повод просить пункт
  expect(
    send({ checkoutSnapshot: { parcel, priceKopecks: null } })?.props
      .deliveryQuoteNeeded,
  ).toBe(false);
});

test("a balance billed again with other delivery is a new letter", () => {
  const first = send({ status: "awaiting_balance", amountTotal: 435000 });
  const second = send({ status: "awaiting_balance", amountTotal: 470000 });
  const same = send({ status: "awaiting_balance", amountTotal: 435000 });

  // Тот же счёт при повторе webhook не дублируется, другой — уходит заново
  expect(first?.idempotencyKey).toBe(same?.idempotencyKey);
  expect(first?.idempotencyKey).not.toBe(second?.idempotencyKey);
  expect(first?.idempotencyKey).toContain(":435000");
});

test("a manual delivery of zero keeps the total but is a new letter", () => {
  const parcel = { weightGrams: 800, lengthCm: 60, widthCm: 30, heightCm: 20 };
  const waiting = send({
    status: "awaiting_balance",
    amountTotal: 390000,
    checkoutSnapshot: { parcel, priceKopecks: null },
  });
  // Мастер выставила доплату заново с бесплатной доставкой: итог тот же
  const manual = send({
    status: "awaiting_balance",
    amountTotal: 390000,
    checkoutSnapshot: null,
  });

  expect(waiting?.props.deliveryQuoteNeeded).toBe(true);
  expect(manual?.props.deliveryQuoteNeeded).toBe(false);
  // Другой текст письма — другой ключ, иначе Resend ответил бы 409
  expect(waiting?.idempotencyKey).not.toBe(manual?.idempotencyKey);
});

test("the pickup-point letter tells the buyer where to get the order", async () => {
  const email = send({
    status: "ready_for_pickup",
    ozonPostingNumbers: ["posting-1"],
  });
  if (!email) throw new Error("expected an email");
  expect(email.subject).toBe("Заказ №1042 ждёт в пункте выдачи — Stariva");
  expect(email.idempotencyKey).toBe(
    `order:order-1:ready_for_pickup:${approvedAt.getTime()}`,
  );
  const html = await render(StarivaOrderEmail(email.props));
  expect(html).toContain("Заказ в пункте выдачи");
  expect(html).toContain("прибыл в пункт выдачи и ждёт вас");
  expect(html).toContain("в приложении Ozon");
});

test("a parcel booked by hand in the Ozon cabinet still points to the Ozon app", async () => {
  const email = send({
    status: "ready_for_pickup",
    ozonPostingNumbers: null,
    deliveryPointId: "pvz-1",
    trackingNumber: "12345678-0001-1",
  });
  if (!email) throw new Error("expected an email");
  const html = await render(StarivaOrderEmail(email.props));
  expect(html).toContain("в приложении Ozon");
});

test("a manual delivery pickup letter does not send the buyer to Ozon", async () => {
  const email = send({ status: "ready_for_pickup", ozonPostingNumbers: null });
  if (!email) throw new Error("expected an email");
  const html = await render(StarivaOrderEmail(email.props));
  expect(html).toContain("прибыл в пункт выдачи и ждёт вас");
  expect(html).toContain("подскажет служба доставки");
  expect(html).not.toContain("Ozon");
});

test("skips service statuses and buyers without email", () => {
  expect(send({ status: "fulfilling" })).toBeNull();
  expect(send({ status: "pending" })).toBeNull();
  expect(send({}, null)).toBeNull();
});
