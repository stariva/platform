import { expect, mock } from "bun:test";

let trackingOrders: {
  id: string;
  number: number;
  kind: "stock" | "made_to_order";
  status: "fulfilling" | "shipped" | "ready_for_pickup";
  ozonPostingNumbers: string[];
}[] = [];
let sellerConfigured = true;
const businessConfigured = true;
const sellerPostings = new Map<
  string,
  { status: string; substatus: string | null } | Error
>();
const businessPostings = new Map<string, string | null>();
const moveProductOrderDeliveryStatus = mock(async () => true);
const notifyCustomer = mock(async () => true);

mock.module("../../src/lib/commerce/orders", () => ({
  listOzonDeliveryTrackingOrders: async () => trackingOrders,
  moveProductOrderDeliveryStatus,
}));
mock.module("../../src/lib/commerce/order-notifications", () => ({
  notifyCustomer,
}));
mock.module("@/lib/ozon-delivery/client", () => ({
  isOzonDeliveryConfigured: () => sellerConfigured,
  getFbsPosting: async (postingNumber: string) => {
    const posting = sellerPostings.get(postingNumber);
    if (posting instanceof Error) throw posting;
    if (!posting) throw new Error("not_found");
    return {
      postingNumber,
      status: posting.status,
      substatus: posting.substatus,
      updatedAt: "2026-01-01T00:00:00Z",
    };
  },
}));
mock.module("@/lib/ozon-business-delivery/client", () => ({
  isOzonBusinessDeliveryConfigured: () => businessConfigured,
  getBusinessPostingsInfo: async (postingNumbers: string[]) =>
    postingNumbers
      .filter((postingNumber) => businessPostings.has(postingNumber))
      .map((postingNumber) => ({
        postingNumber,
        status: businessPostings.get(postingNumber) ?? null,
      })),
}));

const { syncOzonOrderDeliveryStatuses } = await import(
  "../../src/lib/commerce/ozon-delivery-sync"
);

// Запускается отдельным процессом, чтобы моки не подменяли модули других тестов.
const scenario = process.argv[2];
async function test(name: string, run: () => Promise<void>) {
  if (name === scenario) await run();
}

function order(
  kind: "stock" | "made_to_order",
  status: "fulfilling" | "shipped" | "ready_for_pickup",
  ozonPostingNumbers = ["posting-1"],
) {
  return { id: "order-1", number: 42, kind, status, ozonPostingNumbers };
}

function moves() {
  return moveProductOrderDeliveryStatus.mock.calls as unknown as [
    string,
    string,
    string,
  ][];
}

function notices() {
  return notifyCustomer.mock.calls as unknown as [string, string][];
}

await test("a stock posting in delivery moves the order to shipped and emails the buyer", async () => {
  trackingOrders = [order("stock", "fulfilling")];
  sellerPostings.set("posting-1", {
    status: "delivering",
    substatus: "posting_on_way_to_pickup_point",
  });

  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    checked: 1,
    transitioned: 1,
    notified: 1,
    failed: 0,
  });
  expect(moves()).toEqual([["order-1", "fulfilling", "shipped"]]);
  expect(notices()).toEqual([["order-1", "shipped"]]);
});

await test("the seller substatus moves a shipped order to ready for pickup", async () => {
  trackingOrders = [order("stock", "shipped")];
  sellerPostings.set("posting-1", {
    status: "delivering",
    substatus: "posting_in_pickup_point",
  });

  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    checked: 1,
    transitioned: 1,
    notified: 1,
    failed: 0,
  });
  expect(moves()).toEqual([["order-1", "shipped", "ready_for_pickup"]]);
  expect(notices()).toEqual([["order-1", "ready_for_pickup"]]);
});

await test("a made-to-order posting at the delivery point moves the order to ready for pickup", async () => {
  trackingOrders = [order("made_to_order", "shipped")];
  businessPostings.set("posting-1", "READY_FOR_PICKUP");

  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    checked: 1,
    transitioned: 1,
    notified: 1,
    failed: 0,
  });
  expect(moves()).toEqual([["order-1", "shipped", "ready_for_pickup"]]);
  expect(notices()).toEqual([["order-1", "ready_for_pickup"]]);
});

await test("the order is delivered only after every posting is delivered", async () => {
  trackingOrders = [
    order("stock", "ready_for_pickup", ["posting-1", "posting-2"]),
  ];
  sellerPostings.set("posting-1", {
    status: "delivered",
    substatus: "posting_delivered",
  });
  sellerPostings.set("posting-2", {
    status: "delivering",
    substatus: "posting_in_pickup_point",
  });

  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    checked: 1,
    transitioned: 0,
    notified: 0,
    failed: 0,
  });
  expect(moves()).toEqual([]);

  sellerPostings.set("posting-2", {
    status: "delivered",
    substatus: "posting_delivered",
  });
  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    transitioned: 1,
    notified: 1,
  });
  expect(moves()).toEqual([["order-1", "ready_for_pickup", "delivered"]]);
});

await test("one unmoved posting keeps the whole order out of the pickup point", async () => {
  trackingOrders = [order("stock", "fulfilling", ["posting-1", "posting-2"])];
  sellerPostings.set("posting-1", {
    status: "delivering",
    substatus: "posting_in_pickup_point",
  });
  sellerPostings.set("posting-2", {
    status: "awaiting_packaging",
    substatus: null,
  });

  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    checked: 1,
    transitioned: 0,
    notified: 0,
    failed: 0,
  });
  expect(moves()).toEqual([]);
});

await test("an Ozon failure leaves the order for the next sweep", async () => {
  trackingOrders = [order("stock", "shipped")];
  sellerPostings.set("posting-1", new Error("timeout"));

  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    checked: 1,
    transitioned: 0,
    notified: 0,
    failed: 1,
  });
  expect(moves()).toEqual([]);
  expect(notices()).toEqual([]);
});

await test("an unconfigured seller API is reported and its orders are not checked", async () => {
  sellerConfigured = false;
  trackingOrders = [order("stock", "shipped")];

  expect(await syncOzonOrderDeliveryStatuses()).toMatchObject({
    checked: 0,
    transitioned: 0,
    failed: 0,
    sellerConfigured: false,
  });
  expect(moves()).toEqual([]);
});
