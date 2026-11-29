import { expect, mock, test } from "bun:test";
import type { Payment } from "../payments/payment";

// Интеграция с реальной тестовой БД: sweep сам читает заказы и платежи,
// а провайдер и почту подменяем. Локально тест пропускается без отдельной БД.
test.skipIf(!process.env.NOTIFICATION_TEST_DATABASE_URL)(
  "product unpaid reminders verify payments before writing and send only once",
  async () => {
    const url = new URL(process.env.NOTIFICATION_TEST_DATABASE_URL ?? "");
    expect(url.hostname).toBe("127.0.0.1");
    expect(url.pathname).toBe("/stariva_notification_test");
    process.env.POSTGRES_URL = url.href;

    const emails = await import("@stariva/emails");
    const sentKeys = new Set<string>();
    const sendEmail = mock(
      async ({ idempotencyKey }: { idempotencyKey?: string }) => {
        if (idempotencyKey) sentKeys.add(idempotencyKey);
      },
    );
    const wasEmailSent = mock(async (key: string) => sentKeys.has(key));
    mock.module("@stariva/emails", () => ({
      ...emails,
      sendEmail,
      wasEmailSent,
    }));
    mock.module("@/lib/workshops/notifications", () => ({
      siteUrl: () => "https://example.test",
    }));

    const payments = new Map<string, Payment | Error>();
    const getPayment = mock(async (id: string) => {
      const payment = payments.get(id);
      if (payment instanceof Error) throw payment;
      return payment ?? null;
    });
    mock.module("@/lib/payments/yookassa", () => ({ getPayment }));
    mock.module("@/lib/commerce/order-notifications", () => ({
      notifyCustomer: async () => {},
      notifyMadeToOrderPayment: async () => {},
      notifyOrderPaid: async () => {},
      notifyOzonOrderFailed: async () => {},
    }));
    mock.module("@/lib/npd/issue", () => ({
      issueNpdReceipt: async () => {},
    }));
    mock.module("@/lib/ozon-delivery/client", () => ({
      createOzonDeliveryOrder: async () => {
        throw new Error("deposit payments must not create shipments");
      },
    }));
    mock.module("@/lib/workshops/kit-access", () => ({
      grantKitWorkshops: async () => {},
    }));

    const { db } = await import("@stariva/db");
    const { productOrderItems, productOrderPayments, productOrders } =
      await import("@stariva/db/schema");
    const { eq, inArray } = await import("drizzle-orm");
    const { runProductUnpaidOrderSweep } = await import(
      "./product-unpaid-reminder"
    );

    const now = new Date("2026-11-29T18:00:00Z");
    const prefix = crypto.randomUUID();
    const email = `${prefix}@example.test`;
    const orderIds: string[] = [];

    const addOrder = async (
      overrides: Partial<typeof productOrders.$inferInsert> = {},
      payment: {
        status?: "pending" | "succeeded" | "canceled";
        providerId?: string | null;
      } = {},
    ) => {
      const orderId = crypto.randomUUID();
      orderIds.push(orderId);
      await db.insert(productOrders).values({
        id: orderId,
        kind: "made_to_order",
        contactName: "Test Buyer",
        contactPhone: "+79000000000",
        contactEmail: email,
        status: "awaiting_deposit",
        amountProducts: 10000,
        amountDelivery: 2000,
        amountTotal: 12000,
        deliveryMethod: "pickup",
        deliveryPointId: "test-point",
        depositAmount: 12000,
        paymentDueAt: new Date(now.getTime() + 48 * 3600_000),
        createdAt: new Date(now.getTime() - 90 * 60_000),
        ...overrides,
      });
      await db.insert(productOrderItems).values({
        id: crypto.randomUUID(),
        orderId,
        productSlug: `${prefix}-product`,
        name: "Новогодний набор",
        price: 10000,
        quantity: 1,
      });

      const rowId = crypto.randomUUID();
      const providerId =
        payment.providerId === null
          ? null
          : (payment.providerId ?? `${orderId}-payment`);
      await db.insert(productOrderPayments).values({
        id: rowId,
        orderId,
        type: "deposit",
        amount: 12000,
        status: payment.status ?? "pending",
        yookassaPaymentId: providerId,
        confirmationUrl: providerId ? "https://pay.example.test" : null,
      });
      return { orderId, rowId, providerId };
    };

    const providerPayment = (
      rowId: string,
      providerId: string,
      overrides: Partial<Payment> = {},
    ): Payment => ({
      id: providerId,
      status: "pending",
      paid: false,
      amount: { value: "120.00", currency: "RUB" },
      metadata: { orderPaymentId: rowId },
      ...overrides,
    });

    try {
      // Отменённый в ЮKassa платёж: сначала догоняем статус в базе, затем пишем.
      const canceled = await addOrder();
      if (!canceled.providerId) throw new Error("expected provider id");
      payments.set(
        canceled.providerId,
        providerPayment(canceled.rowId, canceled.providerId, {
          status: "canceled",
        }),
      );
      expect(await runProductUnpaidOrderSweep(now)).toMatchObject({
        delivered: 1,
        failed: 0,
      });
      expect(sendEmail).toHaveBeenCalledTimes(1);
      expect(
        (
          await db
            .select({ status: productOrderPayments.status })
            .from(productOrderPayments)
            .where(eq(productOrderPayments.id, canceled.rowId))
        )[0]?.status,
      ).toBe("canceled");

      // Повторный прогон не шлёт второе письмо с тем же ключом.
      sendEmail.mockClear();
      expect(await runProductUnpaidOrderSweep(now)).toMatchObject({
        delivered: 0,
        failed: 0,
      });
      expect(sendEmail).not.toHaveBeenCalled();

      // Потерянный webhook об оплате: перед письмом сверяемся с провайдером,
      // применяем успех и ничего не отправляем.
      const paid = await addOrder();
      if (!paid.providerId) throw new Error("expected provider id");
      payments.set(
        paid.providerId,
        providerPayment(paid.rowId, paid.providerId, {
          status: "succeeded",
          paid: true,
        }),
      );
      sendEmail.mockClear();
      expect(await runProductUnpaidOrderSweep(now)).toMatchObject({
        delivered: 0,
        failed: 0,
      });
      expect(sendEmail).not.toHaveBeenCalled();
      expect(
        (
          await db
            .select({ status: productOrders.status })
            .from(productOrders)
            .where(eq(productOrders.id, paid.orderId))
        )[0]?.status,
      ).toBe("in_production");

      // Платёж так и не дошёл до провайдера — это сбой оформления, а не
      // брошенная оплата; напоминанием его не маскируем.
      const withoutProvider = await addOrder({}, { providerId: null });
      expect(withoutProvider.providerId).toBeNull();
      sendEmail.mockClear();
      expect(await runProductUnpaidOrderSweep(now)).toMatchObject({
        delivered: 0,
        failed: 0,
      });
      expect(sendEmail).not.toHaveBeenCalled();
    } finally {
      if (orderIds.length > 0) {
        await db
          .delete(productOrders)
          .where(inArray(productOrders.id, orderIds));
      }
    }
  },
);
