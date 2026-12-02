import { expect, mock } from "bun:test";
import { OzonDeliveryError } from "../../src/lib/ozon-delivery/errors";
import type {
  DeliveryCheckoutRequest,
  DeliveryCheckoutResponse,
} from "../../src/lib/ozon-delivery/types";

const item = {
  productSlug: "elka",
  ozonSku: 1,
  name: "Ёлка",
  price: 10_000,
  quantity: 1,
};

let eligible = false;
const hasPurchasedElkaWorkshop = mock(async (_userId: string) => eligible);
mock.module("../../src/lib/commerce/elka-kit-offer", () => ({
  hasPurchasedElkaWorkshop,
}));

const resolveInstantMadeToOrderItems = mock(async () => [
  {
    productSlug: "shar",
    name: "Цветочный шар",
    price: 10_000,
    quantity: 1,
    options: { size: "Как на фото", color: "Как на фото", measurements: [] },
  },
]);
const resolveCatalogItems = mock(
  async (_requested: unknown, _options?: { elkaKitOwner?: boolean }) => [item],
);

// Реальный модуль нужен для чистых функций вроде isCatalogProductBuyable,
// которые импортирует server-services, — мок подменяет только резолверы и ошибки.
const catalogActual = await import("../../src/lib/commerce/catalog");
mock.module("../../src/lib/commerce/catalog", () => ({
  ...catalogActual,
  CatalogItemsUnavailableError: class extends Error {
    productSlugs: string[] = [];
  },
  MadeToOrderOptionsError: class extends Error {},
  NewYearMinimumOrderError: class extends Error {
    minimum = 7;
    quantity = 0;
  },
  resolveCatalogItems,
  resolveInstantMadeToOrderItems,
  resolveMadeToOrderItems: async () => [],
}));
const createProductOrder = mock(async (_input: unknown) => ({
  id: "order-1",
  number: 1001,
  amountTotal: 10_000,
}));
const createInstantMadeToOrderOrder = mock(async (_input: unknown) => ({
  id: "order-instant-1",
  number: 1002,
  amountTotal: 25_000,
}));
class InstantOrderTotalChangedError extends Error {}
mock.module("../../src/lib/commerce/orders", () => ({
  InstantOrderTotalChangedError,
  attachOrderPaymentConfirmation: async () => {},
  attachPaymentId: async () => {},
  createInstantMadeToOrderOrder,
  createMadeToOrderOrder: async () => ({}),
  createOrderPayment: async () => "order-payment-1",
  createProductOrder,
}));
class PromoCodeInvalidError extends Error {
  constructor(readonly reason: string) {
    super(`promo_code_invalid:${reason}`);
  }
}
const validateStoredPromoCode = mock(
  async (_code: string, _amount: number) => ({
    valid: true,
    reason: null,
    code: "NEWYEAR",
    discountType: "percent" as const,
    discountValue: 10,
    discountKopecks: 1000,
  }),
);
mock.module("../../src/lib/commerce/promo-codes", () => ({
  PromoCodeInvalidError,
  validateStoredPromoCode,
}));
mock.module("../../src/lib/commerce/order-notifications", () => ({
  notifyCustomer: async () => {},
  notifyMadeToOrderRequested: async () => {},
}));
mock.module("../../src/lib/commerce/order-services", () => ({
  siteUrl: () => "https://stariva.test",
}));
mock.module("@/lib/campaign-attribution", () => ({
  attributionFromRequest: () => null,
}));
mock.module("@/lib/visitor", () => ({ collectVisitor: async () => null }));
mock.module("@/lib/ozon-delivery/auth", () => ({
  getOzonDeliveryToken: async () => "fixture",
  isOzonDeliveryConfigured: () => true,
  invalidateOzonDeliveryToken: () => {},
}));
const { checkout: checkoutWithOzon } = await import(
  "../../src/lib/ozon-delivery/client"
);
const checkDeliveryAvailable = mock(async (_phone: string) => ({
  available: true,
}));
const checkout = mock(
  async (
    _request: DeliveryCheckoutRequest,
  ): Promise<DeliveryCheckoutResponse> => ({
    available: true,
    deliveryPriceKopecks: 30_000,
    splits: [],
  }),
);
mock.module("@/lib/ozon-delivery/client", () => ({
  checkDeliveryAvailable,
  checkout,
}));
const checkBusinessDeliveryClient = mock(async (_phone: string) => ({
  available: true,
}));
const quoteParcel = mock(async (_input: unknown) => ({
  available: true,
  priceKopecks: 15_000,
}));
mock.module("@/lib/ozon-business-delivery/client", () => ({
  checkBusinessDeliveryClient,
  isOzonBusinessDeliveryConfigured: () => true,
  quoteParcel,
}));
let cachedPointKind: "pvz" | "postamat" | null = null;
let cacheReadFails = false;
mock.module("@/lib/ozon-delivery/pickup-points-cache", () => ({
  getCachedPickupPointsInfo: async () => {
    if (cacheReadFails) throw new Error("Cache unavailable");
    return {
      points: cachedPointKind ? [{ kind: cachedPointKind }] : [],
      unavailable: [],
    };
  },
}));
const createPayment = mock(async (_input: { amountKopecks: number }) => ({
  id: "payment-1",
  confirmation: { confirmation_url: "https://yookassa.test/pay" },
}));
mock.module("@/lib/payments/yookassa", () => ({
  createPayment,
  isYooKassaConfigured: () => true,
}));

const { checkoutServices } = await import(
  "../../src/lib/commerce/checkout-services"
);

const ozonDown = () => new OzonDeliveryError("ozon_delivery_timeout", true);
const ozonRefused = () =>
  new OzonDeliveryError("ozon_delivery_request_failed_400: bad point", false);

const quoteInput = {
  contactPhone: "+7 900 123-45-67",
  items: [{ productSlug: "elka", quantity: 1 }],
  delivery: { method: "pickup" as const, pointId: "123" },
};
const createInput = {
  contactName: "Анна",
  contactPhone: "+7 900 123-45-67",
  contactEmail: "anna@example.com",
  items: [{ productSlug: "elka", quantity: 1 }],
  delivery: {
    method: "pickup" as const,
    pointId: "123",
    pointLabel: "ПВЗ Ozon, Москва, Тверская 1",
  },
  personalDataConsent: true as const,
  offerAccepted: true as const,
  userId: null,
  headers: new Headers(),
};

// Запускается отдельным процессом, чтобы моки не подменяли модули других тестов.
const scenario = process.argv[2];
async function test(name: string, run: () => Promise<void>) {
  if (name === scenario) await run();
}

await test("phone check is skipped when Ozon is down", async () => {
  checkDeliveryAvailable.mockRejectedValueOnce(ozonDown());
  expect(await checkoutServices.checkPhone("+7 900 123-45-67")).toEqual({
    status: "ok",
    check: { available: true },
  });
});

await test("phone check still fails on an Ozon refusal", async () => {
  checkDeliveryAvailable.mockRejectedValueOnce(ozonRefused());
  expect(await checkoutServices.checkPhone("+7 900 123-45-67")).toEqual({
    status: "check_failed",
  });
});

await test("quote falls back to free manual delivery when Ozon is down", async () => {
  checkout.mockRejectedValueOnce(ozonDown());
  expect(await checkoutServices.quote(quoteInput)).toEqual({
    status: "ok",
    quote: {
      available: true,
      deliveryPriceKopecks: 0,
      shipments: [],
      manual: true,
    },
  });
});

await test("quote reports an Ozon refusal instead of going manual", async () => {
  checkout.mockRejectedValueOnce(ozonRefused());
  expect(await checkoutServices.quote(quoteInput)).toEqual({
    status: "check_failed",
  });
});

await test("quote refuses a cached postamat without calling Ozon", async () => {
  cachedPointKind = "postamat";
  checkout.mockClear();
  const result = await checkoutServices.quote(quoteInput);
  expect(result).toEqual({
    status: "ok",
    quote: {
      available: false,
      reason:
        "Доставка в постаматы временно недоступна. Выберите пункт выдачи.",
      deliveryPriceKopecks: 0,
      shipments: [],
    },
  });
  expect(checkout).not.toHaveBeenCalled();
});

await test("create refuses a cached postamat without creating a payment", async () => {
  cachedPointKind = "postamat";
  checkout.mockClear();
  createProductOrder.mockClear();
  createPayment.mockClear();
  expect(await checkoutServices.create(createInput)).toEqual({
    status: "delivery_unavailable",
  });
  expect(checkout).not.toHaveBeenCalled();
  expect(createProductOrder).not.toHaveBeenCalled();
  expect(createPayment).not.toHaveBeenCalled();
});

await test("quote and create refuse a postamat when the cache misses or fails", async () => {
  globalThis.fetch = mock(async () =>
    Response.json({
      splits: [
        {
          delivery_schema: "FBS",
          warehouse_id: 1,
          commissions: { total: null },
          items: [{ sku: item.ozonSku, quantity: 1 }],
          delivery_method: { id: 1, delivery_type: "POSTAMAT" },
        },
      ],
    }),
  ) as unknown as typeof fetch;

  for (const fails of [false, true]) {
    cacheReadFails = fails;
    checkout.mockImplementationOnce(checkoutWithOzon);
    expect(await checkoutServices.quote(quoteInput)).toEqual({
      status: "ok",
      quote: {
        available: false,
        reason:
          "Доставка в постаматы временно недоступна. Выберите пункт выдачи.",
        deliveryPriceKopecks: 0,
        shipments: [],
      },
    });
    checkout.mockImplementationOnce(checkoutWithOzon);
    expect(await checkoutServices.create(createInput)).toEqual({
      status: "delivery_unavailable",
    });
  }
  expect(createProductOrder).not.toHaveBeenCalled();
  expect(createPayment).not.toHaveBeenCalled();
});

await test("create takes the order with manual delivery when Ozon is down", async () => {
  checkout.mockRejectedValueOnce(ozonDown());
  const result = await checkoutServices.create(createInput);
  expect(result.status).toBe("ok");
  const [order] = createProductOrder.mock.calls[0] as [
    { checkout: unknown; pointLabel?: string },
  ];
  // Без расчёта Ozon: доставка бесплатна, адрес для мастера — от покупателя
  expect(order.checkout).toBeNull();
  expect(order.pointLabel).toBe("ПВЗ Ozon, Москва, Тверская 1");
  expect(createPayment).toHaveBeenCalledTimes(1);
});

await test("create refuses to charge more delivery than the buyer saw", async () => {
  // Покупатель видел «бесплатно» (Ozon лежал), а теперь Ozon ожил: 300 ₽
  const result = await checkoutServices.create({
    ...createInput,
    expectedDeliveryKopecks: 0,
  });
  expect(result).toEqual({ status: "delivery_price_changed" });
  expect(createProductOrder).not.toHaveBeenCalled();
  expect(createPayment).not.toHaveBeenCalled();
});

await test("create refuses to charge more for products than the buyer saw", async () => {
  const result = await checkoutServices.create({
    ...createInput,
    expectedProductsKopecks: 9_000,
  });
  expect(result).toEqual({ status: "products_price_changed" });
  expect(createProductOrder).not.toHaveBeenCalled();
  expect(createPayment).not.toHaveBeenCalled();
});

await test("create passes verified workshop ownership to catalog pricing", async () => {
  eligible = true;
  const result = await checkoutServices.create({
    ...createInput,
    userId: "owner-1",
    expectedProductsKopecks: 10_000,
  });
  expect(result.status).toBe("ok");
  expect(hasPurchasedElkaWorkshop).toHaveBeenCalledWith("owner-1");
  expect(resolveCatalogItems.mock.calls[0]?.[1]).toEqual({
    elkaKitOwner: true,
  });
});

await test("create goes ahead when the delivery price matches what the buyer saw", async () => {
  const result = await checkoutServices.create({
    ...createInput,
    expectedDeliveryKopecks: 30_000,
  });
  expect(result.status).toBe("ok");
  const [order] = createProductOrder.mock.calls[0] as [
    { checkout: { deliveryPriceKopecks: number } },
  ];
  expect(order.checkout.deliveryPriceKopecks).toBe(30_000);
});

await test("create stays free when Ozon is down and the buyer expected a price", async () => {
  checkout.mockRejectedValueOnce(ozonDown());
  const result = await checkoutServices.create({
    ...createInput,
    expectedDeliveryKopecks: 30_000,
  });
  expect(result.status).toBe("ok");
});

await test("create refuses a manual order that has no address for the point", async () => {
  checkout.mockRejectedValueOnce(ozonDown());
  // Старая вкладка: подписи пункта нет, а Ozon адрес подсказать не может
  const { pointLabel: _, ...delivery } = createInput.delivery;
  expect(await checkoutServices.create({ ...createInput, delivery })).toEqual({
    status: "check_failed",
  });
  checkout.mockRejectedValueOnce(ozonDown());
  expect(
    await checkoutServices.create({
      ...createInput,
      delivery: { ...delivery, pointLabel: "   " },
    }),
  ).toEqual({ status: "check_failed" });
  expect(createProductOrder).not.toHaveBeenCalled();
});

await test("create reports delivery_unavailable when Ozon says no", async () => {
  checkout.mockResolvedValueOnce({
    available: false,
    reason: "Нет доставки",
    deliveryPriceKopecks: 0,
    splits: [],
  });
  expect(await checkoutServices.create(createInput)).toEqual({
    status: "delivery_unavailable",
  });
  expect(createProductOrder).not.toHaveBeenCalled();
});

await test("create does not go manual on an Ozon refusal", async () => {
  checkout.mockRejectedValueOnce(ozonRefused());
  expect(await checkoutServices.create(createInput)).toEqual({
    status: "check_failed",
  });
  expect(createProductOrder).not.toHaveBeenCalled();
});

await test("instant quote uses the fixed New Year parcel and its real delivery price", async () => {
  resolveInstantMadeToOrderItems.mockClear();
  quoteParcel.mockClear();
  const result = await checkoutServices.quoteInstantMadeToOrder({
    contactPhone: "+7 900 123-45-67",
    items: [{ productSlug: "shar", quantity: 1 }],
    delivery: { method: "pickup", pointId: "123" },
  });
  expect(result).toEqual({
    status: "ok",
    quote: { available: true, deliveryPriceKopecks: 15_000 },
  });
  expect(resolveInstantMadeToOrderItems).toHaveBeenCalledTimes(1);
  expect(quoteParcel.mock.calls[0]?.[0]).toMatchObject({
    pointId: "123",
    parcel: { weightGrams: 700, lengthCm: 30, widthCm: 20, heightCm: 10 },
    declaredValueKopecks: 10_000,
  });
});

await test("instant create stores a fully prepaid order without Seller SKU", async () => {
  createInstantMadeToOrderOrder.mockClear();
  createPayment.mockClear();
  const result = await checkoutServices.createInstantMadeToOrder({
    ...createInput,
    expectedTotalKopecks: 25_000,
    items: [{ productSlug: "shar", quantity: 1 }],
    expectedDeliveryKopecks: 15_000,
    expectedProductsKopecks: 10_000,
  });
  expect(result.status).toBe("ok");
  const [order] = createInstantMadeToOrderOrder.mock.calls[0] as [
    {
      amountDelivery: number;
      parcel: unknown;
      items: Array<{ options?: unknown }>;
    },
  ];
  expect(order.amountDelivery).toBe(15_000);
  expect(order.parcel).toEqual({
    weightGrams: 700,
    lengthCm: 30,
    widthCm: 20,
    heightCm: 10,
  });
  expect(order.items[0]?.options).toMatchObject({
    size: "Как на фото",
    color: "Как на фото",
  });
  expect(createPayment).toHaveBeenCalledWith(
    expect.objectContaining({
      amountKopecks: 25_000,
      metadata: expect.objectContaining({ paymentType: "deposit" }),
    }),
  );
});

await test("instant create refuses a higher delivery price than the buyer saw", async () => {
  createInstantMadeToOrderOrder.mockClear();
  const result = await checkoutServices.createInstantMadeToOrder({
    ...createInput,
    expectedTotalKopecks: 25_000,
    items: [{ productSlug: "shar", quantity: 1 }],
    expectedDeliveryKopecks: 14_000,
  });
  expect(result).toEqual({ status: "delivery_price_changed" });
  expect(createInstantMadeToOrderOrder).not.toHaveBeenCalled();
});

await test("instant promo validation uses server catalog prices", async () => {
  validateStoredPromoCode.mockClear();
  const result = await checkoutServices.validateInstantMadeToOrderPromo({
    code: "newyear",
    items: [{ productSlug: "shar", quantity: 1 }],
  });
  expect(result).toEqual({
    status: "ok",
    validation: {
      valid: true,
      reason: null,
      code: "NEWYEAR",
      discountType: "percent",
      discountValue: 10,
      discountKopecks: 1000,
      productsKopecks: 10_000,
    },
  });
  expect(validateStoredPromoCode).toHaveBeenCalledWith("newyear", 10_000);
});

await test("instant promo validation applies promo after the second-box discount", async () => {
  const options = {
    size: "Как на фото",
    color: "Как на фото",
    measurements: [],
  };
  resolveInstantMadeToOrderItems.mockResolvedValueOnce([
    {
      productSlug: "novogodniy-nabor-zimniy-uyut",
      name: "Зимний уют",
      price: 100_000,
      quantity: 1,
      options,
    },
    {
      productSlug: "novogodniy-nabor-russkaya-skazka",
      name: "Русская сказка",
      price: 100_000,
      quantity: 1,
      options,
    },
    {
      productSlug: "novogodnyaya-podarochnaya-korobka",
      name: "Подарочная коробка",
      price: 20_000,
      quantity: 2,
      options,
    },
  ]);
  validateStoredPromoCode.mockClear();
  const result = await checkoutServices.validateInstantMadeToOrderPromo({
    code: "newyear",
    items: [{ productSlug: "shar", quantity: 1 }],
  });
  expect(result.status).toBe("ok");
  if (result.status === "ok") {
    expect(result.validation.productsKopecks).toBe(240_000);
  }
  expect(validateStoredPromoCode).toHaveBeenCalledWith("newyear", 230_000);
});

await test("instant promo validation applies promo after the 2027 ornament discount", async () => {
  const options = {
    size: "Как на фото",
    color: "Как на фото",
    measurements: [],
  };
  resolveInstantMadeToOrderItems.mockResolvedValueOnce([
    {
      productSlug: "novogodnee-ukrashenie-shar",
      name: "Цветочный шар",
      price: 10_000,
      quantity: 7,
      newYearFigurines: 1,
      options,
    },
    {
      productSlug: "novogodnee-ukrashenie-2027",
      name: "Оберег 2027. Год Красной Козы",
      price: 100_000,
      quantity: 1,
      options,
    },
  ]);
  validateStoredPromoCode.mockClear();
  const result = await checkoutServices.validateInstantMadeToOrderPromo({
    code: "newyear",
    items: [{ productSlug: "shar", quantity: 1 }],
  });
  expect(result.status).toBe("ok");
  if (result.status === "ok") {
    expect(result.validation.productsKopecks).toBe(170_000);
  }
  expect(validateStoredPromoCode).toHaveBeenCalledWith("newyear", 145_000);
});

await test("instant create passes the promo code into the order", async () => {
  createInstantMadeToOrderOrder.mockClear();
  const result = await checkoutServices.createInstantMadeToOrder({
    ...createInput,
    expectedTotalKopecks: 24_000,
    promoCode: "NEWYEAR",
    items: [{ productSlug: "shar", quantity: 1 }],
    expectedDeliveryKopecks: 15_000,
    expectedProductsKopecks: 10_000,
  });
  expect(result.status).toBe("ok");
  const [order] = createInstantMadeToOrderOrder.mock.calls[0] as [
    { promoCode?: string; expectedTotalKopecks: number },
  ];
  expect(order.promoCode).toBe("NEWYEAR");
  expect(order.expectedTotalKopecks).toBe(24_000);
});

await test("instant create reports an invalid promo without creating payment", async () => {
  createInstantMadeToOrderOrder.mockClear();
  createPayment.mockClear();
  createInstantMadeToOrderOrder.mockImplementationOnce(async () => {
    throw new PromoCodeInvalidError("Лимит использования промокода исчерпан");
  });
  const result = await checkoutServices.createInstantMadeToOrder({
    ...createInput,
    expectedTotalKopecks: 24_000,
    promoCode: "NEWYEAR",
    items: [{ productSlug: "shar", quantity: 1 }],
  });
  expect(result).toEqual({
    status: "promo_code_invalid",
    reason: "Лимит использования промокода исчерпан",
  });
  expect(createPayment).not.toHaveBeenCalled();
});
