import { expect, test } from "bun:test";
import { setCookie } from "@orpc/server/helpers";
import type { Session } from "@stariva/auth";

const { safe } = await import("@orpc/client");
const {
  BoostyActivationRateLimitedError,
  WorkshopAlreadyOwnedError,
  WorkshopCodeUsedError,
} = await import("../contract");
const { lastSetCookies, lastStatus, wireClient } = await import(
  "../testing/wire-client"
);

const session = {
  user: { id: "user-1", email: "olga@example.test" },
} as Session;

function workshops(overrides: Record<string, unknown> = {}) {
  return {
    activateBoosty: async () => ({ status: "ok" as const, queued: false }),
    redeem: async () => ({
      status: "activated" as const,
      coursePath: "/account/workshops/elka",
    }),
    createPayment: async () => ({
      status: "payment" as const,
      confirmationUrl: "https://pay.example.test/1",
      orderId: "order-1",
    }),
    ...overrides,
  } as never;
}

test("boosty activation returns queued flag", async () => {
  const result = await wireClient({
    services: {
      workshops: workshops({
        activateBoosty: async () => ({ status: "ok", queued: true }),
      }),
    },
  }).workshops.activateBoosty({ email: "olga@example.test" });
  expect(result).toEqual({ queued: true });
});

test("boosty rate limit is a typed 429", async () => {
  const [error] = await safe(
    wireClient({
      services: {
        workshops: workshops({
          activateBoosty: async () => ({ status: "rate_limited" }),
        }),
      },
    }).workshops.activateBoosty({ email: "olga@example.test" }),
  );
  expect(error).toBeInstanceOf(BoostyActivationRateLimitedError);
  expect(lastStatus()).toBe(429);
});

test("signed-in code activation redirects to the course", async () => {
  const seen: unknown[] = [];
  const result = await wireClient({
    session,
    services: {
      workshops: workshops({
        redeem: async (_input: unknown, meta: unknown) => {
          seen.push(meta);
          return { status: "activated", coursePath: "/account/workshops/elka" };
        },
      }),
    },
  }).workshops.redeem({ code: "482719" });
  expect(result).toEqual({
    status: "activated",
    coursePath: "/account/workshops/elka",
  });
  expect(seen[0]).toMatchObject({
    user: { id: "user-1", email: "olga@example.test" },
  });
});

test("used code keeps alreadyOwned data and 409", async () => {
  const [error] = await safe(
    wireClient({
      services: {
        workshops: workshops({
          redeem: async () => ({
            status: "used",
            alreadyOwned: true,
            coursePath: "/account/workshops/elka",
            message: "Этот мастер-класс уже есть в вашем кабинете",
          }),
        }),
      },
    }).workshops.redeem({ code: "482719" }),
  );
  expect(error).toBeInstanceOf(WorkshopCodeUsedError);
  expect(error).toMatchObject({
    data: { alreadyOwned: true, coursePath: "/account/workshops/elka" },
  });
  expect(lastStatus()).toBe(409);
});

test("payment creation returns confirmation and passes response headers", async () => {
  const seen: unknown[] = [];
  const result = await wireClient({
    session,
    services: {
      workshops: workshops({
        createPayment: async (_input: unknown, meta: unknown) => {
          seen.push(meta);
          return {
            status: "payment",
            confirmationUrl: "https://pay.example.test/1",
            orderId: "order-1",
          };
        },
      }),
    },
  }).workshops.createPayment({ slug: "elka", provider: "yookassa" });
  expect(result).toEqual({
    status: "payment",
    confirmationUrl: "https://pay.example.test/1",
    orderId: "order-1",
  });
  expect(seen[0]).toMatchObject({
    user: { id: "user-1", email: "olga@example.test" },
  });
  expect((seen[0] as { resHeaders?: Headers }).resHeaders).toBeInstanceOf(
    Headers,
  );
});

test("already owned workshop is a typed 409 with the service message", async () => {
  const [error] = await safe(
    wireClient({
      services: {
        workshops: workshops({
          createPayment: async () => ({
            status: "already_owned",
            message: "У вас уже есть доступ к этому курсу",
          }),
        }),
      },
    }).workshops.createPayment({ slug: "elka", provider: "yookassa" }),
  );
  expect(error).toBeInstanceOf(WorkshopAlreadyOwnedError);
  expect(error).toMatchObject({
    message: "У вас уже есть доступ к этому курсу",
    data: { alreadyOwned: true },
  });
  expect(lastStatus()).toBe(409);
});

test("response headers reach the wire for payment cookies", async () => {
  await wireClient({
    services: {
      workshops: workshops({
        createPayment: async (
          _input: unknown,
          meta: { resHeaders?: Headers },
        ) => {
          setCookie(meta.resHeaders, "stariva_workshop_order", "order.token", {
            httpOnly: true,
            path: "/",
          });
          return {
            status: "payment",
            confirmationUrl: "https://pay.example.test/1",
            orderId: "order-1",
          };
        },
      }),
    },
  }).workshops.createPayment({ slug: "elka", provider: "yookassa" });
  expect(lastSetCookies().join("; ")).toContain("stariva_workshop_order=");
});

test("boosty email is trimmed and lowercased before the service", async () => {
  const seen: string[] = [];
  await wireClient({
    services: {
      workshops: workshops({
        activateBoosty: async (input: { email: string }) => {
          seen.push(input.email);
          return { status: "ok", queued: false };
        },
      }),
    },
  }).workshops.activateBoosty({ email: " Buyer@Example.Test " });
  expect(seen).toEqual(["buyer@example.test"]);
});
