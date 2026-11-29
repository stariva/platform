import { beforeEach, expect, mock, test } from "bun:test";
import type { CampaignAttribution } from "@stariva/db/schema";
import { NextRequest } from "next/server";
import type { CheckoutLeadInput } from "@/lib/commerce/checkout-lead-log";

const recorded: {
  lead: CheckoutLeadInput;
  userId: string | null;
  attribution: CampaignAttribution | null;
}[] = [];
let sessionUserId: string | null = null;

mock.module("@/lib/auth/session", () => ({
  getSession: async () =>
    sessionUserId ? { user: { id: sessionUserId } } : null,
}));
// Подменяем только запись: схема запроса — настоящая
const leadLog = await import("@/lib/commerce/checkout-lead-log");
mock.module("@/lib/commerce/checkout-lead-log", () => ({
  ...leadLog,
  recordCheckoutLead: async (
    lead: CheckoutLeadInput,
    {
      userId,
      attribution,
    }: { userId: string | null; attribution: CampaignAttribution | null },
  ) => {
    recorded.push({ lead, userId, attribution });
  },
}));

const { POST } = await import("./route");

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

const request = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest("http://localhost/api/checkout/lead", {
    method: "POST",
    headers: { "user-agent": CHROME, ...headers },
    body: JSON.stringify(body),
  });

const line = {
  productSlug: "tunika-5565",
  fulfillmentType: "stock" as const,
  name: "Туника",
  price: 350000,
  quantity: 1,
};

const lead = {
  cartId: "0b9f6a52-5f1e-4a8e-9a43-1f7c1c1e2d3a",
  contactName: "Ольга",
  contactPhone: "+79991234567",
  contactEmail: "olga@example.com",
  items: [line],
  delivery: {
    method: "pickup",
    pointId: "102482",
    pointTitle: "Пункт выдачи",
    address: "Москва, Тверская 1",
    cost: 29000,
  },
};

beforeEach(() => {
  recorded.length = 0;
  sessionUserId = null;
});

test("пишет лид гостя целиком: контакты, состав и доставка", async () => {
  const response = await POST(request(lead));
  expect(response.status).toBe(204);
  expect(recorded).toHaveLength(1);
  expect(recorded[0]?.userId).toBeNull();
  expect(recorded[0]?.lead.contactEmail).toBe("olga@example.com");
  expect(recorded[0]?.lead.delivery?.cost).toBe(29000);
});

test("лид без доставки валиден: человек прошёл только шаг контактов", async () => {
  const { delivery: _delivery, ...withoutDelivery } = lead;
  const response = await POST(request(withoutDelivery));
  expect(response.status).toBe(204);
  expect(recorded[0]?.lead.delivery).toBeUndefined();
});

test("привязывает лид к аккаунту, если посетитель вошёл", async () => {
  sessionUserId = "user-1";
  await POST(request(lead));
  expect(recorded[0]?.userId).toBe("user-1");
});

test("отбрасывает лишние поля и отказывает без контактов", async () => {
  const withExtra = await POST(request({ ...lead, orderId: "fake-order" }));
  expect(withExtra.status).toBe(204);
  expect(recorded[0]?.lead).not.toHaveProperty("orderId");

  recorded.length = 0;
  const noContacts = await POST(
    request({ cartId: lead.cartId, items: [line] }),
  );
  expect(noContacts.status).toBe(400);
  expect(recorded).toHaveLength(0);
});

test("не пишет ботов", async () => {
  const response = await POST(
    request(lead, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
  );
  expect(response.status).toBe(204);
  expect(recorded).toHaveLength(0);
});
