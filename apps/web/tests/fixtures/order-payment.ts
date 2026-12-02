import { expect, mock } from "bun:test";
import type { Payment } from "../../src/lib/payments/payment";

const order = {
  id: "order-1",
  number: 42,
  kind: "stock",
  status: "pending",
  amountTotal: 12000,
  amountDiscount: 0,
  amountDelivery: 2000,
  depositAmount: null as number | null,
  paymentDueAt: null as Date | null,
  deliveryMethod: "pickup",
  deliveryPointId: "point-1",
};
const item = {
  id: "item-1",
  name: "Изделие",
  price: 10000,
  quantity: 1,
  ozonSku: 1,
};
const getProductOrderItems = mock(async () => [item]);
const getProductOrderCustomerEmail = mock(
  async (): Promise<string | null> => "buyer@example.test",
);
const claimProductOrderShipment = mock(
  async (): Promise<string | null> => "attempt-1",
);
const markProductOrderOzonFailed = mock(async () => {});
const attachOzonOrder = mock(async () => {});
// Порядок вызовов: мастеру сообщают после отправления, а не до него
const calls: string[] = [];
const getOrderPayment = mock(
  async (): Promise<{
    id: string;
    orderId: string;
    type: string;
    amount: number;
    status?: string;
    staffNotifiedAt?: Date | null;
  } | null> => null,
);
const applyMadeToOrderPayment = mock(async () => true);
const listOrderPayments = mock(async (): Promise<unknown[]> => []);
const markOrderPaymentSucceeded = mock(async () => false);
const markOrderPaymentCanceled = mock(async (_id: string) => {});
mock.module("../../src/lib/commerce/orders", () => ({
  getProductOrderById: async () => order,
  markProductOrderPaid: async () => true,
  getProductOrderItems,
  getProductOrderCustomerEmail,
  claimProductOrderShipment,
  markProductOrderOzonFailed,
  attachOzonOrder,
  applyMadeToOrderPayment,
  getOrderPayment,
  listOrderPayments,
  markOrderPaymentCanceled,
  markOrderPaymentSucceeded,
  markProductOrderCanceled: async () => {},
}));
const createMadeToOrderShipment = mock(
  async (_orderId: string, paymentId: string) => {
    calls.push(`ship:${paymentId}`);
  },
);
mock.module("../../src/lib/commerce/made-to-order-shipment", () => ({
  createMadeToOrderShipment,
}));
const notifyOzonOrderFailed = mock(async () => {});
const notifyMadeToOrderPayment = mock(async (id: string) => {
  calls.push(`notify:${id}`);
});
const notifyOrderPaid = mock(async (_id: string) => {});
const notifyCustomer = mock(async (_id: string) => {});
mock.module("../../src/lib/commerce/order-notifications", () => ({
  notifyCustomer,
  notifyMadeToOrderPayment,
  notifyOrderPaid,
  notifyOzonOrderFailed,
}));
const issueNpdReceipt = mock(async () => {});
mock.module("@/lib/npd/issue", () => ({ issueNpdReceipt }));
const createOzonDeliveryOrder = mock(async () => ({
  orderId: "ozon-1",
  postingNumbers: ["posting-1"],
}));
mock.module("@/lib/ozon-delivery/client", () => ({ createOzonDeliveryOrder }));
mock.module("@/lib/payments/yookassa", () => ({
  getPayment: async () => null,
  kopecksToValue: (amount: number) => (amount / 100).toFixed(2),
}));
const fetchPayment = mock(async (_id: string): Promise<Payment | null> => null);
mock.module("@/lib/payments/status", () => ({ fetchPayment }));
const grantKitWorkshops = mock(async (_id: string) => {});
mock.module("@/lib/workshops/kit-access", () => ({ grantKitWorkshops }));
const { applyProductOrderPayment, syncPendingProductOrder } = await import(
  "../../src/lib/commerce/order-payment"
);
const apply = () =>
  applyProductOrderPayment(order.id, {
    id: "payment-1",
    status: "succeeded",
    paid: true,
    amount: { value: "120.00", currency: "RUB" },
  });

// Запускается отдельным процессом, чтобы моки не подменяли модули других тестов.
const scenario = process.argv[2];
async function test(name: string, run: () => Promise<void>) {
  if (name === scenario) await run();
}

await test("item loading failures claim the shipment and notify staff before rethrowing", async () => {
  const error = new Error("items unavailable");
  getProductOrderItems.mockRejectedValueOnce(error);
  await expect(apply()).rejects.toBe(error);
  expect(claimProductOrderShipment).toHaveBeenCalledTimes(1);
  expect(markProductOrderOzonFailed).toHaveBeenCalledWith(
    order.id,
    "attempt-1",
  );
  expect(notifyOzonOrderFailed).toHaveBeenCalledWith(order.id);
  expect(createOzonDeliveryOrder).not.toHaveBeenCalled();
});

await test("receipt preparation failures use the same shipment fallback", async () => {
  const error = new Error("email lookup failed");
  getProductOrderCustomerEmail.mockRejectedValueOnce(error);
  await expect(apply()).rejects.toBe(error);
  expect(markProductOrderOzonFailed).toHaveBeenCalledWith(
    order.id,
    "attempt-1",
  );
  expect(notifyOzonOrderFailed).toHaveBeenCalledWith(order.id);
});

await test("fallback leaves another worker's shipment alone", async () => {
  getProductOrderItems.mockRejectedValueOnce(new Error("items unavailable"));
  claimProductOrderShipment.mockResolvedValueOnce(null);
  await expect(apply()).rejects.toThrow("items unavailable");
  expect(markProductOrderOzonFailed).not.toHaveBeenCalled();
  expect(notifyOzonOrderFailed).not.toHaveBeenCalled();
});

await test("Ozon failures reuse the claimed attempt", async () => {
  createOzonDeliveryOrder.mockRejectedValueOnce(new Error("Ozon unavailable"));
  await expect(apply()).rejects.toThrow("Ozon unavailable");
  expect(claimProductOrderShipment).toHaveBeenCalledTimes(1);
  expect(markProductOrderOzonFailed).toHaveBeenCalledWith(
    order.id,
    "attempt-1",
  );
  expect(notifyOzonOrderFailed).toHaveBeenCalledWith(order.id);
});

await test("receipts are still processed when a shipment needs no new attempt", async () => {
  claimProductOrderShipment.mockResolvedValueOnce(null);
  await apply();
  expect(issueNpdReceipt).toHaveBeenCalledTimes(1);
  expect(createOzonDeliveryOrder).not.toHaveBeenCalled();
});

await test("successful shipment remains linked to its attempt", async () => {
  await apply();
  expect(attachOzonOrder).toHaveBeenCalledWith(
    order.id,
    "attempt-1",
    "ozon-1",
    ["posting-1"],
  );
  expect(markProductOrderOzonFailed).not.toHaveBeenCalled();
});

await test("manual delivery orders skip Ozon and are left for the master", async () => {
  order.deliveryMethod = "manual";
  await apply();
  // Чек выпускается, а отправление не трогаем и «сбоем Ozon» не считаем
  expect(issueNpdReceipt).toHaveBeenCalledTimes(1);
  expect(claimProductOrderShipment).not.toHaveBeenCalled();
  expect(createOzonDeliveryOrder).not.toHaveBeenCalled();
  expect(markProductOrderOzonFailed).not.toHaveBeenCalled();
  expect(notifyOzonOrderFailed).not.toHaveBeenCalled();
});

await test("a receipt failure on a manual order is not reported as an Ozon failure", async () => {
  order.deliveryMethod = "manual";
  const error = new Error("email lookup failed");
  getProductOrderCustomerEmail.mockRejectedValueOnce(error);
  await expect(apply()).rejects.toBe(error);
  expect(claimProductOrderShipment).not.toHaveBeenCalled();
  expect(markProductOrderOzonFailed).not.toHaveBeenCalled();
  expect(notifyOzonOrderFailed).not.toHaveBeenCalled();
});

await test("a lost master notification on a manual order makes the webhook retry", async () => {
  order.deliveryMethod = "manual";
  const error = new Error("staff_notification_failed");
  notifyOrderPaid.mockRejectedValueOnce(error);
  // Для ручного заказа уведомление — единственный сигнал отправить посылку
  await expect(apply()).rejects.toBe(error);
  expect(markProductOrderOzonFailed).not.toHaveBeenCalled();
});

await test("a lost master notification on an Ozon order is only logged", async () => {
  notifyOrderPaid.mockRejectedValueOnce(new Error("staff_notification_failed"));
  await apply();
  expect(attachOzonOrder).toHaveBeenCalledTimes(1);
});

// Доплата заказа под заказ: webhook создаёт отправление, затем сообщает мастеру
const applyStage = (type: "deposit" | "balance", amount = 12000) => {
  order.kind = "made_to_order";
  getOrderPayment.mockResolvedValueOnce({
    id: "row-1",
    orderId: order.id,
    type,
    amount,
  });
  return applyProductOrderPayment(order.id, {
    id: "payment-1",
    status: "succeeded",
    paid: true,
    amount: { value: (amount / 100).toFixed(2), currency: "RUB" },
    metadata: { orderPaymentId: "row-1" },
  });
};

await test("a balance payment gives the shipment its own id before the master is told", async () => {
  // По этому id неподтверждённый заказ снова делает уведомление об оплате
  // неотправленным, поэтому оно должно идти после отправления
  await applyStage("balance");
  expect(createMadeToOrderShipment).toHaveBeenCalledWith(order.id, "row-1");
  expect(calls).toEqual(["ship:row-1", "notify:row-1"]);
});

await test("a shipment failure still tells the master and then rethrows", async () => {
  const error = new Error("Ozon unavailable");
  createMadeToOrderShipment.mockImplementationOnce(
    async (_orderId, paymentId) => {
      calls.push(`ship:${paymentId}`);
      throw error;
    },
  );
  await expect(applyStage("balance")).rejects.toBe(error);
  expect(calls).toEqual(["ship:row-1", "notify:row-1"]);
});

await test("a deposit never touches the shipment", async () => {
  await applyStage("deposit");
  expect(createMadeToOrderShipment).not.toHaveBeenCalled();
  expect(calls).toEqual(["notify:row-1"]);
});

await test("a full prepayment receipt lists the items and delivery rather than a deposit", async () => {
  order.depositAmount = 12000;
  issueNpdReceipt.mockClear();
  await applyStage("deposit");
  expect(createMadeToOrderShipment).not.toHaveBeenCalled();
  expect(issueNpdReceipt).toHaveBeenCalledWith(
    expect.objectContaining({
      services: [
        { name: "Изделие", amount: 10000, quantity: 1 },
        { name: "Доставка", amount: 2000, quantity: 1 },
      ],
    }),
  );
});

await test("an old deposit link issues a receipt for the amount actually paid", async () => {
  order.depositAmount = order.amountTotal;
  await applyStage("deposit", 6000);
  expect(issueNpdReceipt).toHaveBeenCalledWith(
    expect.objectContaining({
      services: [{ name: "Изделие, предоплата", amount: 6000, quantity: 1 }],
    }),
  );
});

await test("kit access is retried before shipment claims", async () => {
  const error = new Error("access unavailable");
  grantKitWorkshops.mockRejectedValueOnce(error);
  await expect(apply()).rejects.toBe(error);
  expect(claimProductOrderShipment).not.toHaveBeenCalled();
  await apply();
  expect(grantKitWorkshops).toHaveBeenCalledTimes(2);
});

await test("kit access runs even when shipment is already claimed", async () => {
  claimProductOrderShipment.mockResolvedValue(null);
  await apply();
  await apply();
  expect(grantKitWorkshops).toHaveBeenCalledTimes(2);
  expect(createOzonDeliveryOrder).not.toHaveBeenCalled();
});

await test("balance fulfillment retries after shipment failure", async () => {
  createMadeToOrderShipment.mockRejectedValueOnce(new Error("retry shipment"));
  await expect(applyStage("balance")).rejects.toThrow("retry shipment");
  await applyStage("balance");
  expect(createMadeToOrderShipment).toHaveBeenCalledTimes(2);
  expect(grantKitWorkshops).toHaveBeenCalledTimes(2);
});

await test("an overdue made-to-order payment is checked when the order opens", async () => {
  order.kind = "made_to_order";
  order.status = "awaiting_deposit";
  order.paymentDueAt = new Date(Date.now() - 60_000);
  const row = {
    id: "row-1",
    orderId: order.id,
    type: "deposit",
    amount: 12000,
    status: "pending",
    yookassaPaymentId: "provider-1",
    confirmationUrl: "https://pay.example.test",
    createdAt: new Date(),
    paidAt: null,
    staffNotifiedAt: null,
  };
  listOrderPayments.mockResolvedValueOnce([row]);
  getOrderPayment.mockResolvedValueOnce(row);
  markOrderPaymentSucceeded.mockResolvedValueOnce(true);
  applyMadeToOrderPayment.mockImplementationOnce(async () => {
    order.status = "in_production";
    return true;
  });
  fetchPayment.mockResolvedValueOnce({
    id: "provider-1",
    status: "succeeded",
    paid: true,
    amount: { value: "120.00", currency: "RUB" },
    metadata: { orderPaymentId: row.id },
  });

  await syncPendingProductOrder(
    order as unknown as Parameters<typeof syncPendingProductOrder>[0],
  );

  expect(fetchPayment).toHaveBeenCalledWith("provider-1");
  expect(applyMadeToOrderPayment).toHaveBeenCalledWith(
    order.id,
    "deposit",
    12000,
  );
});

const depositRow = (id: string, status: string, providerId: string) => ({
  id,
  orderId: order.id,
  type: "deposit",
  amount: 12000,
  status,
  yookassaPaymentId: providerId,
  confirmationUrl: "https://pay.example.test",
  createdAt: new Date(),
  paidAt: null,
  staffNotifiedAt: null,
});
const paidDeposit = (providerId: string, rowId: string): Payment => ({
  id: providerId,
  status: "succeeded",
  paid: true,
  amount: { value: "120.00", currency: "RUB" },
  metadata: { orderPaymentId: rowId },
});

await test("a recorded payment whose stage did not advance is advanced when the order opens", async () => {
  order.kind = "made_to_order";
  order.status = "awaiting_deposit";
  const row = depositRow("row-1", "succeeded", "provider-1");
  listOrderPayments.mockResolvedValueOnce([row]);
  getOrderPayment.mockResolvedValueOnce(row);
  // Строка уже отмечена прошлой попыткой, а этап тогда не продвинулся
  markOrderPaymentSucceeded.mockResolvedValueOnce(false);
  applyMadeToOrderPayment.mockImplementationOnce(async () => {
    order.status = "in_production";
    return true;
  });
  fetchPayment.mockResolvedValueOnce(paidDeposit("provider-1", row.id));

  const synced = await syncPendingProductOrder(
    order as unknown as Parameters<typeof syncPendingProductOrder>[0],
  );

  expect(fetchPayment).toHaveBeenCalledWith("provider-1");
  expect(applyMadeToOrderPayment).toHaveBeenCalledWith(
    order.id,
    "deposit",
    12000,
  );
  expect(notifyCustomer).toHaveBeenCalledWith(order.id);
  expect(synced.status).toBe("in_production");
});

await test("a payment the master was told about is not applied after the terms are approved again", async () => {
  order.kind = "made_to_order";
  order.status = "awaiting_deposit";
  const row = {
    ...depositRow("row-1", "succeeded", "provider-1"),
    staffNotifiedAt: new Date(),
  };
  listOrderPayments.mockResolvedValueOnce([row]);
  getOrderPayment.mockResolvedValueOnce(row);
  fetchPayment.mockResolvedValueOnce(paidDeposit("provider-1", row.id));

  const synced = await syncPendingProductOrder(
    order as unknown as Parameters<typeof syncPendingProductOrder>[0],
  );

  expect(applyMadeToOrderPayment).not.toHaveBeenCalled();
  expect(notifyCustomer).not.toHaveBeenCalled();
  expect(synced.status).toBe("awaiting_deposit");
});

await test("a refunded payment never advances the stage", async () => {
  order.kind = "made_to_order";
  order.status = "awaiting_deposit";
  // Записана прошлой попыткой, мастеру о ней не сообщали, а деньги уже вернули
  const row = depositRow("row-1", "succeeded", "provider-1");
  listOrderPayments.mockResolvedValueOnce([row]);
  getOrderPayment.mockResolvedValueOnce(row);
  fetchPayment.mockResolvedValueOnce({
    ...paidDeposit("provider-1", row.id),
    refunded_amount: { value: "120.00", currency: "RUB" },
  });

  await syncPendingProductOrder(
    order as unknown as Parameters<typeof syncPendingProductOrder>[0],
  );

  expect(applyMadeToOrderPayment).not.toHaveBeenCalled();
  expect(markOrderPaymentCanceled).not.toHaveBeenCalled();
});

await test("a payment refunded before it was recorded is not counted as paid", async () => {
  order.kind = "made_to_order";
  order.status = "awaiting_deposit";
  const row = depositRow("row-1", "pending", "provider-1");
  listOrderPayments.mockResolvedValueOnce([row]);
  getOrderPayment.mockResolvedValueOnce(row);
  fetchPayment.mockResolvedValueOnce({
    ...paidDeposit("provider-1", row.id),
    refunded_amount: { value: "120.00", currency: "RUB" },
  });

  await syncPendingProductOrder(
    order as unknown as Parameters<typeof syncPendingProductOrder>[0],
  );

  // Иначе следующая оплата этапа сочтётся двойной
  expect(markOrderPaymentCanceled).toHaveBeenCalledWith("row-1");
  expect(markOrderPaymentSucceeded).not.toHaveBeenCalled();
  expect(applyMadeToOrderPayment).not.toHaveBeenCalled();
  expect(issueNpdReceipt).not.toHaveBeenCalled();
  expect(notifyMadeToOrderPayment).not.toHaveBeenCalled();
});

await test("a late webhook does not revive a payment canceled after a refund", async () => {
  order.kind = "made_to_order";
  getOrderPayment.mockResolvedValueOnce({
    ...depositRow("row-1", "canceled", "provider-1"),
  });

  await applyProductOrderPayment(order.id, {
    ...paidDeposit("provider-1", "row-1"),
    refunded_amount: { value: "120.00", currency: "RUB" },
  });

  expect(markOrderPaymentSucceeded).not.toHaveBeenCalled();
  expect(applyMadeToOrderPayment).not.toHaveBeenCalled();
  expect(notifyMadeToOrderPayment).not.toHaveBeenCalled();
});

await test("every paid link is checked when the order opens", async () => {
  order.kind = "made_to_order";
  order.status = "awaiting_deposit";
  const first = depositRow("row-1", "pending", "provider-1");
  const second = depositRow("row-2", "pending", "provider-2");
  listOrderPayments.mockResolvedValueOnce([first, second]);
  getOrderPayment.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  markOrderPaymentSucceeded
    .mockResolvedValueOnce(true)
    .mockResolvedValueOnce(true);
  applyMadeToOrderPayment
    .mockImplementationOnce(async () => {
      order.status = "in_production";
      return true;
    })
    .mockImplementationOnce(async () => false);
  fetchPayment
    .mockResolvedValueOnce(paidDeposit("provider-1", first.id))
    .mockResolvedValueOnce(paidDeposit("provider-2", second.id));

  await syncPendingProductOrder(
    order as unknown as Parameters<typeof syncPendingProductOrder>[0],
  );

  // Второе списание тоже записано и попадёт мастеру, хотя заказ уже в работе
  expect(fetchPayment).toHaveBeenCalledWith("provider-1");
  expect(fetchPayment).toHaveBeenCalledWith("provider-2");
  expect(markOrderPaymentSucceeded).toHaveBeenCalledWith("row-2");
  expect(notifyMadeToOrderPayment).toHaveBeenCalledWith("row-2");
});

if (
  scenario ===
    "a balance payment gives the shipment its own id before the master is told" ||
  scenario === "a deposit never touches the shipment"
) {
  expect(grantKitWorkshops).toHaveBeenCalledTimes(
    scenario ===
      "a balance payment gives the shipment its own id before the master is told"
      ? 1
      : 0,
  );
}
