import { error, oc } from "@orpc/contract";
import {
  cartEventInputSchema,
  cartValidateInputSchema,
  cartValidationResponseSchema,
  voidOutputSchema,
} from "./tracking";

/** Каталог не загрузился, корзину нельзя сверить. */
export const CatalogUnavailableError = error("CATALOG_UNAVAILABLE", {
  message: "Каталог временно недоступен",
});

export const cartContract = {
  /** Снимок цен и остатков корзины перед checkout. */
  validate: oc
    .errors({ [CatalogUnavailableError.code]: CatalogUnavailableError })
    .input(cartValidateInputSchema)
    .output(cartValidationResponseSchema),
  /** Аналитическое событие корзины и оплаты; ответ клиенту не нужен. */
  recordEvent: oc.input(cartEventInputSchema).output(voidOutputSchema),
};
