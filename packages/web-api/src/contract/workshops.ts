import { error, oc } from "@orpc/contract";
import { z } from "zod";
import { PaymentCreateFailedError, PaymentsUnavailableError } from "./orders";

/** Покупка и активация мастер-классов. Тексты ошибок видит покупатель. */

export const BoostyActivationUnavailableError = error(
  "BOOSTY_ACTIVATION_UNAVAILABLE",
  {
    message: "Сервис временно недоступен. Попробуйте ещё раз через пару минут.",
  },
);

export const BoostyActivationRateLimitedError = error(
  "BOOSTY_ACTIVATION_RATE_LIMITED",
  {
    message:
      "Слишком много попыток активации. Попробуйте через час или напишите Ольге в чат заказа.",
  },
);

export const WorkshopCodeInvalidError = error("WORKSHOP_CODE_INVALID", {
  message: "В коде 6 цифр — проверьте, все ли на месте",
});

export const WorkshopCodeRateLimitedError = error(
  "WORKSHOP_CODE_RATE_LIMITED",
  {
    message:
      "Слишком много неверных кодов. Попробуйте через час или напишите Ольге в чат заказа.",
  },
);

export const WorkshopCodeNotFoundError = error("WORKSHOP_CODE_NOT_FOUND", {
  message: "Такого кода нет. Сверьте цифры с сообщением Ольги.",
});

export const WorkshopUnavailableError = error("WORKSHOP_UNAVAILABLE", {
  message:
    "Мастер-класс по этому коду сейчас недоступен. Напишите Ольге в чат заказа.",
});

/** Код уже активирован или курс уже куплен; `alreadyOwned` ведёт в кабинет. */
export const WorkshopCodeUsedError = error("WORKSHOP_CODE_USED", {
  message: "Этот код уже активирован.",
  data: z.object({
    alreadyOwned: z.boolean(),
    coursePath: z.string().optional(),
  }),
});

export const WorkshopNotFoundError = error("WORKSHOP_NOT_FOUND", {
  message: "Мастер-класс не найден",
});

export const BundleNotFoundError = error("BUNDLE_NOT_FOUND", {
  message: "Комбо не найдено",
});

/** Повторная оплата не нужна: доступ уже есть у этого email или аккаунта. */
export const WorkshopAlreadyOwnedError = error("WORKSHOP_ALREADY_OWNED", {
  message: "У вас уже есть доступ к этому курсу",
  data: z.object({ alreadyOwned: z.literal(true) }),
});

export const BoostyUnavailableError = error("BOOSTY_UNAVAILABLE", {
  message: "Оплата через Boosty недоступна",
});

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Укажите корректный email")
  .max(254);

export const activateBoostyInputSchema = z.object({ email });
export const redeemWorkshopInputSchema = z.object({
  code: z.string().max(40),
  email: email.optional(),
  personalDataConsent: z.boolean().optional(),
});
export const createWorkshopPaymentInputSchema = z.object({
  slug: z.string().min(1),
  bundle: z.string().min(1).optional(),
  email: email.optional(),
  name: z.string().trim().max(120).optional(),
  personalDataConsent: z.boolean().optional(),
  provider: z.enum(["yookassa", "robokassa", "boosty"]).default("yookassa"),
});

export const workshopsContract = {
  /** Активация pending-заказа Boosty по email покупателя. */
  activateBoosty: oc
    .errors({
      [BoostyActivationUnavailableError.code]: BoostyActivationUnavailableError,
      [BoostyActivationRateLimitedError.code]: BoostyActivationRateLimitedError,
    })
    .input(activateBoostyInputSchema)
    .output(z.object({ queued: z.boolean() })),

  /** Активация шестизначного кода с маркетплейса. */
  redeem: oc
    .errors({
      [WorkshopCodeInvalidError.code]: WorkshopCodeInvalidError,
      [WorkshopCodeRateLimitedError.code]: WorkshopCodeRateLimitedError,
      [WorkshopCodeNotFoundError.code]: WorkshopCodeNotFoundError,
      [WorkshopUnavailableError.code]: WorkshopUnavailableError,
      [WorkshopCodeUsedError.code]: WorkshopCodeUsedError,
    })
    .input(redeemWorkshopInputSchema)
    .output(
      z.discriminatedUnion("status", [
        z.object({
          status: z.literal("activated"),
          coursePath: z.string(),
        }),
        z.object({
          status: z.literal("sent"),
          email: z.string(),
          title: z.string(),
        }),
      ]),
    ),

  /** Создание заказа на мастер-класс или комбо и ссылки на оплату. */
  createPayment: oc
    .errors({
      [WorkshopNotFoundError.code]: WorkshopNotFoundError,
      [BundleNotFoundError.code]: BundleNotFoundError,
      [WorkshopAlreadyOwnedError.code]: WorkshopAlreadyOwnedError,
      [BoostyUnavailableError.code]: BoostyUnavailableError,
      [PaymentsUnavailableError.code]: PaymentsUnavailableError,
      [PaymentCreateFailedError.code]: PaymentCreateFailedError,
    })
    .input(createWorkshopPaymentInputSchema)
    .output(
      z.discriminatedUnion("status", [
        z.object({ status: z.literal("free"), emailSent: z.boolean() }),
        z.object({
          status: z.literal("payment"),
          confirmationUrl: z.string(),
          orderId: z.string(),
        }),
      ]),
    ),
};

export type ActivateBoostyInput = z.infer<typeof activateBoostyInputSchema>;
export type RedeemWorkshopInput = z.infer<typeof redeemWorkshopInputSchema>;
export type CreateWorkshopPaymentInput = z.infer<
  typeof createWorkshopPaymentInputSchema
>;
