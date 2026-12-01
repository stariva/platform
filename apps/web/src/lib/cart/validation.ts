import {
  type CartValidationLine,
  cartValidationLineSchema,
  cartValidationResponseSchema,
} from "@stariva/web-api/contract";

export type { CartValidationLine };
export { cartValidationLineSchema, cartValidationResponseSchema };

/** Ключ строки ответа: один и тот же товар бывает и готовым, и под заказ. */
export function validationLineKey(line: {
  productSlug: string;
  fulfillmentType: "stock" | "made_to_order";
}): string {
  return `${line.fulfillmentType}:${line.productSlug}`;
}
