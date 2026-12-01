import { cart } from "../procedures";

const validate = cart.validate.handler(async ({ input, context, errors }) => {
  const userId = input.kitAccessMode
    ? null
    : ((await context.getSession().catch(() => null))?.user.id ?? null);
  const result = await context.services.cart.validate({ ...input, userId });
  if (result.status === "unavailable") {
    throw errors.CATALOG_UNAVAILABLE();
  }
  return { lines: result.lines };
});

const recordEvent = cart.recordEvent.handler(async ({ input, context }) => {
  await context.services.cart.recordEvent(input, {
    userId: (await context.getSession().catch(() => null))?.user.id ?? null,
    headers: context.headers,
  });
});

export const cartRouter = { validate, recordEvent };
