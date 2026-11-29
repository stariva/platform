import { expect, test } from "bun:test";
import { render } from "@react-email/components";
import StarivaOrderUnpaidEmail, {
  orderUnpaidEmailSubject,
} from "./emails/stariva-order-unpaid";

const orderUrl =
  "https://stariva.ru/order/order-1?utm_source=email&utm_medium=reminder&utm_campaign=unpaid-order";

test("unpaid product order email reassures the buyer and links back to the order", async () => {
  const html = await render(
    StarivaOrderUnpaidEmail({
      orderNumber: 1042,
      orderUrl,
      items: [{ name: "Набор «Сказочный терем»", quantity: 1, image: null }],
      amountTotal: 177800,
      amountDelivery: 29900,
      paymentDueLabel: "2 декабря",
    }),
  );

  expect(html).toContain("Оплата не завершилась");
  expect(html).toContain("деньги не списались");
  expect(html).toContain(`href="${orderUrl.replaceAll("&", "&amp;")}"`);
  expect(html).toMatch(/1\s*778\s*₽/);
  expect(html).toContain("299");
  expect(html).toContain("2 декабря");
  expect(html).toContain("Набор «Сказочный терем»");
  expect(orderUnpaidEmailSubject({ orderNumber: 1042 })).toBe(
    "Оплата заказа №1042 не завершилась — Stariva",
  );
});

test("unpaid product order email omits empty delivery and deadline rows", async () => {
  const html = await render(
    StarivaOrderUnpaidEmail({
      orderNumber: 1042,
      orderUrl,
      items: [],
      amountTotal: 100000,
      amountDelivery: 0,
      paymentDueLabel: null,
    }),
  );

  expect(html).not.toContain("В том числе доставка");
  expect(html).not.toContain("Оплатить до");
});
