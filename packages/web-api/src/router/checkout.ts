import { checkout } from "../procedures";

const saveLead = checkout.saveLead.handler(async ({ input, context }) => {
  await context.services.checkout.saveLead(input, {
    userId: (await context.getSession().catch(() => null))?.user.id ?? null,
    headers: context.headers,
  });
});

const checkPhone = checkout.checkPhone.handler(
  async ({ input, context, errors }) => {
    const result = await context.services.checkout.checkPhone(input.phone);
    switch (result.status) {
      case "ok":
        return result.check;
      case "unconfigured":
        throw errors.DELIVERY_UNAVAILABLE();
      case "check_failed":
        throw errors.CHECKOUT_CHECK_FAILED({
          message: "Не удалось проверить доступность доставки",
        });
    }
  },
);

const quote = checkout.quote.handler(async ({ input, context, errors }) => {
  const result = await context.services.checkout.quote(input);
  switch (result.status) {
    case "ok":
      return result.quote;
    case "unconfigured":
      throw errors.DELIVERY_UNAVAILABLE();
    case "items_unavailable":
      throw errors.ITEMS_UNAVAILABLE({
        data: { unavailableProductSlugs: result.unavailableProductSlugs },
      });
    case "check_failed":
      throw errors.CHECKOUT_CHECK_FAILED({
        message: "Не удалось рассчитать стоимость доставки",
      });
  }
});

const create = checkout.create.handler(async ({ input, context, errors }) => {
  const session = await context.getSession();
  const result = await context.services.checkout.create({
    ...input,
    userId: session?.user.id ?? null,
    headers: context.headers,
  });
  switch (result.status) {
    case "ok":
      return result.order;
    case "unconfigured":
      throw errors.PAYMENTS_UNAVAILABLE();
    case "items_unavailable":
      throw errors.ITEMS_UNAVAILABLE({
        data: { unavailableProductSlugs: result.unavailableProductSlugs },
      });
    case "check_failed":
      throw errors.CHECKOUT_CHECK_FAILED();
    case "delivery_unavailable":
      throw errors.DELIVERY_NOT_AVAILABLE();
    case "delivery_price_changed":
      throw errors.DELIVERY_PRICE_CHANGED();
    case "products_price_changed":
      throw errors.PRODUCTS_PRICE_CHANGED();
    case "payment_failed":
      throw errors.PAYMENT_CREATE_FAILED();
  }
});

const checkInstantMadeToOrderPhone =
  checkout.checkInstantMadeToOrderPhone.handler(
    async ({ input, context, errors }) => {
      const result =
        await context.services.checkout.checkInstantMadeToOrderPhone(
          input.phone,
        );
      switch (result.status) {
        case "ok":
          return result.check;
        case "unconfigured":
          throw errors.DELIVERY_UNAVAILABLE();
        case "check_failed":
          throw errors.CHECKOUT_CHECK_FAILED({
            message: "Не удалось проверить доступность доставки",
          });
      }
    },
  );

const quoteInstantMadeToOrder = checkout.quoteInstantMadeToOrder.handler(
  async ({ input, context, errors }) => {
    const result =
      await context.services.checkout.quoteInstantMadeToOrder(input);
    switch (result.status) {
      case "ok":
        return result.quote;
      case "unconfigured":
        throw errors.DELIVERY_UNAVAILABLE();
      case "items_unavailable":
        throw errors.ITEMS_UNAVAILABLE({
          data: { unavailableProductSlugs: result.unavailableProductSlugs },
        });
      case "minimum_order_not_met":
        throw errors.MINIMUM_ORDER_NOT_MET({
          data: { minimum: result.minimum, quantity: result.quantity },
        });
      case "check_failed":
        throw errors.CHECKOUT_CHECK_FAILED({
          message: "Не удалось рассчитать стоимость доставки",
        });
    }
    throw errors.CHECKOUT_CHECK_FAILED({
      message: "Не удалось рассчитать стоимость доставки",
    });
  },
);

const validateInstantMadeToOrderPromo =
  checkout.validateInstantMadeToOrderPromo.handler(
    async ({ input, context, errors }) => {
      const result =
        await context.services.checkout.validateInstantMadeToOrderPromo(input);
      switch (result.status) {
        case "ok":
          return result.validation;
        case "items_unavailable":
          throw errors.ITEMS_UNAVAILABLE({
            data: { unavailableProductSlugs: result.unavailableProductSlugs },
          });
        case "minimum_order_not_met":
          throw errors.MINIMUM_ORDER_NOT_MET({
            data: { minimum: result.minimum, quantity: result.quantity },
          });
        case "check_failed":
          throw errors.CHECKOUT_CHECK_FAILED({
            message: "Не удалось проверить промокод",
          });
      }
    },
  );

const createInstantMadeToOrder = checkout.createInstantMadeToOrder.handler(
  async ({ input, context, errors }) => {
    const session = await context.getSession();
    const result = await context.services.checkout.createInstantMadeToOrder({
      ...input,
      userId: session?.user.id ?? null,
      headers: context.headers,
    });
    switch (result.status) {
      case "ok":
        return result.order;
      case "unconfigured":
        throw errors.PAYMENTS_UNAVAILABLE();
      case "items_unavailable":
        throw errors.ITEMS_UNAVAILABLE({
          data: { unavailableProductSlugs: result.unavailableProductSlugs },
        });
      case "minimum_order_not_met":
        throw errors.MINIMUM_ORDER_NOT_MET({
          data: { minimum: result.minimum, quantity: result.quantity },
        });
      case "check_failed":
        throw errors.CHECKOUT_CHECK_FAILED();
      case "delivery_unavailable":
        throw errors.DELIVERY_NOT_AVAILABLE();
      case "delivery_price_changed":
        throw errors.DELIVERY_PRICE_CHANGED();
      case "products_price_changed":
        throw errors.PRODUCTS_PRICE_CHANGED();
      case "order_total_changed":
        throw errors.ORDER_TOTAL_CHANGED();
      case "promo_code_invalid":
        throw errors.PROMO_CODE_INVALID({
          data: { reason: result.reason },
        });
      case "payment_failed":
        throw errors.PAYMENT_CREATE_FAILED();
    }
  },
);

const requestMadeToOrder = checkout.requestMadeToOrder.handler(
  async ({ input, context, errors }) => {
    const session = await context.getSession();
    const result = await context.services.checkout.requestMadeToOrder({
      ...input,
      userId: session?.user.id ?? null,
      headers: context.headers,
    });
    switch (result.status) {
      case "ok":
        return result.request;
      case "items_unavailable":
        throw errors.ITEMS_UNAVAILABLE({
          data: { unavailableProductSlugs: result.unavailableProductSlugs },
        });
      case "options_unavailable":
        throw errors.OPTIONS_UNAVAILABLE();
      case "delivery_point_unavailable":
        throw errors.DELIVERY_POINT_UNAVAILABLE();
      case "check_failed":
        throw errors.CHECKOUT_CHECK_FAILED({
          message: "Не удалось проверить заявку",
        });
    }
  },
);

export const checkoutRouter = {
  saveLead,
  checkPhone,
  quote,
  create,
  checkInstantMadeToOrderPhone,
  quoteInstantMadeToOrder,
  validateInstantMadeToOrderPromo,
  createInstantMadeToOrder,
  requestMadeToOrder,
};
