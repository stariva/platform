import { type as orpcType } from "@orpc/contract";
import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !/\p{Cc}/u.test(value))
    .optional();

/** Заход посетителя в текущей браузерной сессии. */
export const sessionEntrySchema = z.object({
  landing: z.string().max(200),
  referrer: text(100),
  utm_source: text(120),
  utm_medium: text(120),
  utm_campaign: text(120),
  utm_content: text(120),
  utm_term: text(120),
  yclid: text(120),
  rb_clickid: text(120),
  at: z.iso.datetime(),
});

const quantity = z.number().int().min(0).max(99);
const fulfillmentTypeSchema = z.enum(["stock", "made_to_order"]);

const eventLineSchema = z.object({
  productSlug: z.string().min(1).max(256),
  fulfillmentType: fulfillmentTypeSchema,
  name: z.string().min(1).max(300),
  price: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  options: z
    .object({ size: z.string().max(60), color: z.string().max(60) })
    .optional(),
});

/** Изменение корзины из браузера. */
export const cartEventInputSchema = z.object({
  cartId: z.string().regex(/^[\w-]{8,64}$/),
  action: z.enum(["add", "remove", "quantity", "clear", "sync", "order"]),
  changes: z
    .array(eventLineSchema.extend({ before: quantity, after: quantity }))
    .max(100),
  items: z
    .array(
      eventLineSchema.extend({
        image: z.string().max(1000).optional(),
        quantity: quantity.min(1),
      }),
    )
    .max(100),
  orderId: z.string().min(1).max(100).optional(),
  entry: sessionEntrySchema.optional().catch(undefined),
});

/** Черновик оформления заказа из браузера. */
export const checkoutLeadInputSchema = z.object({
  cartId: z.string().regex(/^[\w-]{8,64}$/),
  contactName: z.string().trim().min(1).max(120),
  contactPhone: z.string().trim().min(3).max(32),
  contactEmail: z.string().trim().max(254).optional(),
  comment: z.string().trim().max(1500).optional(),
  items: z
    .array(
      eventLineSchema.extend({
        image: z.string().max(1000).optional(),
        quantity: quantity.min(1),
      }),
    )
    .min(1)
    .max(100),
  delivery: z
    .object({
      method: z.enum(["pickup", "courier"]),
      pointId: z.string().max(100).optional(),
      pointTitle: z.string().max(300).optional(),
      address: z.string().max(500).optional(),
      cost: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    })
    .optional(),
  entry: sessionEntrySchema.optional().catch(undefined),
});

/** Позиции, для которых корзина просит актуальные цены и остатки. */
export const cartValidateInputSchema = z.object({
  kitAccessMode: z.enum(["single_lesson", "separate_gifts"]).optional(),
  lines: z
    .array(
      z.object({
        productSlug: z.string().min(1).max(256),
        fulfillmentType: fulfillmentTypeSchema,
      }),
    )
    .min(1)
    .max(100),
});

const leadTimeDaysSchema = z.object({
  min: z.number().int().positive(),
  max: z.number().int().positive(),
});

export const cartValidationLineSchema = z.discriminatedUnion("available", [
  z.object({
    productSlug: z.string(),
    fulfillmentType: fulfillmentTypeSchema,
    available: z.literal(true),
    name: z.string(),
    image: z.string(),
    ozonSku: z.number().int().positive().optional(),
    price: z.number().int().positive(),
    maxQuantity: z.number().int().positive(),
    kit: z.boolean().optional(),
    newYearSubcategory: z
      .enum(["ornaments", "ornament_sets", "gift_boxes"])
      .optional(),
    leadTimeDays: leadTimeDaysSchema.optional(),
  }),
  z.object({
    productSlug: z.string(),
    fulfillmentType: fulfillmentTypeSchema,
    available: z.literal(false),
    reason: z.enum(["missing", "sold_out"]),
  }),
]);

export const cartValidationResponseSchema = z.object({
  lines: z.array(cartValidationLineSchema).max(100),
});

export type CartEventInput = z.infer<typeof cartEventInputSchema>;
export type CheckoutLeadInput = z.infer<typeof checkoutLeadInputSchema>;
export type CartValidateInput = z.infer<typeof cartValidateInputSchema>;
export type CartValidationLine = z.infer<typeof cartValidationLineSchema>;
export const voidOutputSchema = orpcType<void>();
