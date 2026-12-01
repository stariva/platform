import { expect, test } from "bun:test";
import type { Session } from "@stariva/auth";

const { safe } = await import("@orpc/client");
const { CatalogUnavailableError } = await import("../contract");
const { lastStatus, wireClient } = await import("../testing/wire-client");

const session = { user: { id: "user-1" } } as Session;
const validLine = {
  productSlug: "lamp",
  fulfillmentType: "stock" as const,
  available: true as const,
  name: "Абажур",
  image: "/lamp.webp",
  price: 1000,
  maxQuantity: 3,
};

test("cart validation returns lines and respects kit access mode", async () => {
  const seen: Array<{ userId: string | null; kitAccessMode?: string }> = [];
  const client = wireClient({
    session,
    services: {
      cart: {
        validate: async (input) => {
          seen.push(input);
          return { status: "ok", lines: [validLine] };
        },
        recordEvent: async () => {},
      },
    },
  });
  const result = await client.cart.validate({
    kitAccessMode: "single_lesson",
    lines: [{ productSlug: "lamp", fulfillmentType: "stock" }],
  });
  expect(result).toEqual({ lines: [validLine] });
  expect(seen).toEqual([
    {
      userId: null,
      kitAccessMode: "single_lesson",
      lines: [{ productSlug: "lamp", fulfillmentType: "stock" }],
    },
  ]);
});

test("cart validation failure is a typed 503", async () => {
  const [error] = await safe(
    wireClient().cart.validate({
      lines: [{ productSlug: "lamp", fulfillmentType: "stock" }],
    }),
  );
  expect(error).toBeInstanceOf(CatalogUnavailableError);
  expect(lastStatus()).toBe(503);
});

test("cart event and checkout lead reach services with session and headers", async () => {
  const events: unknown[] = [];
  const leads: unknown[] = [];
  const client = wireClient({
    session,
    services: {
      cart: {
        validate: async () => ({ status: "unavailable" }),
        recordEvent: async (input, meta) => {
          events.push({
            input,
            userId: meta.userId,
            hasHeaders: !!meta.headers,
          });
        },
      },
      checkout: {
        saveLead: async (input, meta) => {
          leads.push({
            input,
            userId: meta.userId,
            hasHeaders: !!meta.headers,
          });
        },
      } as never,
    },
  });
  const item = {
    productSlug: "lamp",
    fulfillmentType: "stock" as const,
    name: "Абажур",
    price: 1000,
  };
  await client.cart.recordEvent({
    cartId: "cart-1234",
    action: "add",
    changes: [{ ...item, before: 0, after: 1 }],
    items: [{ ...item, quantity: 1 }],
  });
  await client.checkout.saveLead({
    cartId: "cart-1234",
    contactName: "Ольга",
    contactPhone: "+79001234567",
    items: [{ ...item, quantity: 1 }],
  });
  expect(events).toEqual([
    {
      input: expect.objectContaining({ cartId: "cart-1234", action: "add" }),
      userId: "user-1",
      hasHeaders: true,
    },
  ]);
  expect(leads).toEqual([
    {
      input: expect.objectContaining({ cartId: "cart-1234" }),
      userId: "user-1",
      hasHeaders: true,
    },
  ]);
});
