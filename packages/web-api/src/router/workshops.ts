import { ORPCError } from "@orpc/server";
import { workshops } from "../procedures";

const activateBoosty = workshops.activateBoosty.handler(
  async ({ input, context, errors }) => {
    const result = await context.services.workshops.activateBoosty(input, {
      headers: context.headers,
    });
    switch (result.status) {
      case "ok":
        return { queued: result.queued };
      case "rate_limited":
        throw errors.BOOSTY_ACTIVATION_RATE_LIMITED();
      case "unavailable":
        throw errors.BOOSTY_ACTIVATION_UNAVAILABLE();
    }
  },
);

const redeem = workshops.redeem.handler(async ({ input, context, errors }) => {
  const session = await context.getSession().catch(() => null);
  const result = await context.services.workshops.redeem(input, {
    user: session?.user ?? null,
    headers: context.headers,
  });
  switch (result.status) {
    case "activated":
      return { status: "activated", coursePath: result.coursePath };
    case "sent":
      return { status: "sent", email: result.email, title: result.title };
    case "invalid_code":
      throw errors.WORKSHOP_CODE_INVALID();
    case "missing_email":
      throw new ORPCError("BAD_REQUEST", {
        message: "Укажите email — на него придёт доступ",
      });
    case "consent_required":
      throw new ORPCError("BAD_REQUEST", {
        message: "Нужно согласие на обработку персональных данных",
      });
    case "rate_limited":
      throw errors.WORKSHOP_CODE_RATE_LIMITED();
    case "not_found":
      throw errors.WORKSHOP_CODE_NOT_FOUND();
    case "unavailable":
      throw errors.WORKSHOP_UNAVAILABLE();
    case "used":
      throw errors.WORKSHOP_CODE_USED({
        message: result.message,
        data: {
          alreadyOwned: result.alreadyOwned,
          ...(result.coursePath ? { coursePath: result.coursePath } : {}),
        },
      });
  }
});

const createPayment = workshops.createPayment.handler(
  async ({ input, context, errors }) => {
    const session = await context.getSession().catch(() => null);
    const result = await context.services.workshops.createPayment(input, {
      user: session?.user ?? null,
      headers: context.headers,
      resHeaders: context.resHeaders,
    });
    switch (result.status) {
      case "free":
        return { status: "free", emailSent: result.emailSent };
      case "payment":
        return {
          status: "payment",
          confirmationUrl: result.confirmationUrl,
          orderId: result.orderId,
        };
      case "missing_email":
        throw new ORPCError("BAD_REQUEST", {
          message: "Укажите email — на него придёт доступ",
        });
      case "consent_required":
        throw new ORPCError("BAD_REQUEST", {
          message: "Нужно согласие на обработку персональных данных",
        });
      case "workshop_not_found":
        throw errors.WORKSHOP_NOT_FOUND();
      case "bundle_not_found":
        throw errors.BUNDLE_NOT_FOUND();
      case "already_owned":
        throw errors.WORKSHOP_ALREADY_OWNED({
          message: result.message,
          data: { alreadyOwned: true },
        });
      case "boosty_unavailable":
        throw errors.BOOSTY_UNAVAILABLE();
      case "payments_unavailable":
        throw errors.PAYMENTS_UNAVAILABLE();
      case "payment_link_missing":
        throw errors.PAYMENT_CREATE_FAILED({
          message: "Не удалось получить ссылку на оплату",
        });
      case "payment_failed":
        throw errors.PAYMENT_CREATE_FAILED();
    }
  },
);

export const workshopsRouter = { activateBoosty, redeem, createPayment };
