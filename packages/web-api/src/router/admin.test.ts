import { expect, mock, test } from "bun:test";
import type {
  OzonReviewSyncResult,
  OzonStockPushResult,
  WebClient,
} from "../contract";
import { JOBS_SECRET, ADMIN_SECRET as secret } from "../testing/setup";

let configured = true;
let pushed: string[][] = [];
let push = async (slugs: string[]): Promise<OzonStockPushResult> => ({
  updated: ["offer-1"],
  syncedSlugs: slugs,
  failed: [],
  hidden: [123],
  shown: [],
});
mock.module("../services/ozon-stock", () => ({
  isOzonSellerConfigured: () => configured,
  pushStockToOzon: async (slugs: string[]) => {
    pushed.push(slugs);
    return push(slugs);
  },
  pullStockFromOzon: async () => ({
    configured: true,
    checked: 0,
    lowered: [],
  }),
}));

let reviewSyncCalls = 0;
let syncReviews = async (): Promise<OzonReviewSyncResult> => ({
  scanned: 12,
  created: 2,
  updated: 1,
  skipped: 8,
  unlinked: 1,
  failed: 0,
  partial: false,
});
mock.module("../services/ozon-reviews", () => ({
  syncOzonReviews: async () => {
    reviewSyncCalls++;
    return syncReviews();
  },
}));

const { safe } = await import("@orpc/client");
const { OzonRequestFailedError } = await import("../contract");
const { lastStatus, wireClient } = await import("../testing/wire-client");

/** Клиент как у админки: секрет в Authorization. */
function client(authorization: string): WebClient {
  return wireClient({ authorization });
}

test("rejects the jobs secret for admin procedures", async () => {
  pushed = [];
  const [error] = await safe(
    client(`Bearer ${JOBS_SECRET}`).admin.ozon.pushStock({
      slugs: ["vase"],
    }),
  );
  expect(error).toMatchObject({ code: "UNAUTHORIZED" });
  expect(lastStatus()).toBe(401);
  expect(pushed).toEqual([]);
});

test("pushes stock for the given slugs", async () => {
  pushed = [];
  const result = await client(`Bearer ${secret}`).admin.ozon.pushStock({
    slugs: ["vase"],
  });
  expect(result.syncedSlugs).toEqual(["vase"]);
  expect(pushed).toEqual([["vase"]]);
});

test("refuses an empty slug list", async () => {
  const [error] = await safe(
    client(`Bearer ${secret}`).admin.ozon.pushStock({ slugs: [] }),
  );
  expect(error).toMatchObject({ code: "BAD_REQUEST" });
  expect(lastStatus()).toBe(400);
});

test("reports missing Ozon keys", async () => {
  configured = false;
  const [, , definedError] = await safe(
    client(`Bearer ${secret}`).admin.ozon.pushStock({ slugs: ["vase"] }),
  );
  configured = true;
  expect(definedError?.code).toBe("OZON_NOT_CONFIGURED");
  expect(lastStatus()).toBe(503);
});

test("details the Ozon failure behind a typed error", async () => {
  push = async () => {
    throw new Error("ozon_seller_request_failed_500: invalid api key");
  };
  const [error] = await safe(
    client(`Bearer ${secret}`).admin.ozon.pushStock({ slugs: ["vase"] }),
  );
  expect(error).toBeInstanceOf(OzonRequestFailedError);
  expect((error as Error).message).toBe(
    "ozon_seller_request_failed_500: invalid api key",
  );
  expect(lastStatus()).toBe(502);
});

test("syncs Ozon reviews only for the admin secret", async () => {
  reviewSyncCalls = 0;
  const [error] = await safe(
    client(`Bearer ${JOBS_SECRET}`).admin.ozon.syncReviews(),
  );
  expect(error).toMatchObject({ code: "UNAUTHORIZED" });
  expect(lastStatus()).toBe(401);
  expect(reviewSyncCalls).toBe(0);

  const result = await client(`Bearer ${secret}`).admin.ozon.syncReviews();
  expect(result).toEqual({
    scanned: 12,
    created: 2,
    updated: 1,
    skipped: 8,
    unlinked: 1,
    failed: 0,
    partial: false,
  });
  expect(reviewSyncCalls).toBe(1);
});

test("review sync reports missing Ozon keys", async () => {
  configured = false;
  const [, , definedError] = await safe(
    client(`Bearer ${secret}`).admin.ozon.syncReviews(),
  );
  configured = true;
  expect(definedError?.code).toBe("OZON_NOT_CONFIGURED");
  expect(lastStatus()).toBe(503);
});

test("review sync details the Ozon failure behind a typed error", async () => {
  syncReviews = async () => {
    throw new Error("ozon_seller_request_failed_403: premium plus required");
  };
  const [error] = await safe(
    client(`Bearer ${secret}`).admin.ozon.syncReviews(),
  );
  expect(error).toBeInstanceOf(OzonRequestFailedError);
  expect((error as Error).message).toBe(
    "ozon_seller_request_failed_403: premium plus required",
  );
  expect(lastStatus()).toBe(502);
});

test("revalidate rejects the jobs secret", async () => {
  const revalidatePaths = mock((_paths: string[]) => {});
  const [error] = await safe(
    wireClient({
      authorization: `Bearer ${JOBS_SECRET}`,
      services: { revalidatePaths },
    }).admin.revalidate({ paths: ["/"] }),
  );
  expect(error).toMatchObject({ code: "UNAUTHORIZED" });
  expect(lastStatus()).toBe(401);
  expect(revalidatePaths).not.toHaveBeenCalled();
});

test("revalidate passes the paths to the storefront", async () => {
  const revalidatePaths = mock((_paths: string[]) => {});
  const paths = ["/catalog/interior/abazhur-4756", "/sitemap.xml"];
  const result = await wireClient({
    authorization: `Bearer ${secret}`,
    services: { revalidatePaths },
  }).admin.revalidate({ paths });
  expect(result).toEqual({ revalidated: 2 });
  expect(revalidatePaths).toHaveBeenCalledWith(paths);
});

test("Boosty purchase notification needs the admin secret", async () => {
  const notifyBoostyOrder = mock(async (_orderId: string) => true);
  const orderId = "ca3c92e8-1de4-4b88-8f73-249719e87b80";
  const [error] = await safe(
    wireClient({
      authorization: `Bearer ${JOBS_SECRET}`,
      services: { notifyBoostyOrder },
    }).admin.notifyBoostyOrder({ orderId }),
  );
  expect(error).toMatchObject({ code: "UNAUTHORIZED" });
  expect(notifyBoostyOrder).not.toHaveBeenCalled();

  const result = await wireClient({
    authorization: `Bearer ${secret}`,
    services: { notifyBoostyOrder },
  }).admin.notifyBoostyOrder({ orderId });
  expect(result).toEqual({ sent: true });
  expect(notifyBoostyOrder).toHaveBeenCalledWith(orderId);
});

test("a Boosty receipt is issued for the admin after manual confirmation", async () => {
  const issueBoostyReceipt = mock(async (_orderId: string) => true);
  const orderId = "ca3c92e8-1de4-4b88-8f73-249719e87b80";
  const [error] = await safe(
    wireClient({
      authorization: `Bearer ${JOBS_SECRET}`,
      services: { issueBoostyReceipt },
    }).admin.issueBoostyReceipt({ orderId }),
  );
  expect(error).toMatchObject({ code: "UNAUTHORIZED" });
  expect(issueBoostyReceipt).not.toHaveBeenCalled();

  const result = await wireClient({
    authorization: `Bearer ${secret}`,
    services: { issueBoostyReceipt },
  }).admin.issueBoostyReceipt({ orderId });
  expect(result).toEqual({ issued: true });
  expect(issueBoostyReceipt).toHaveBeenCalledWith(orderId);
});

test("revalidate refuses anything that is not a page path", async () => {
  const revalidatePaths = mock((_paths: string[]) => {});
  for (const paths of [[], ["https://evil.example/"], ["/a?b=1"]]) {
    const [error] = await safe(
      wireClient({
        authorization: `Bearer ${secret}`,
        services: { revalidatePaths },
      }).admin.revalidate({ paths }),
    );
    expect(error).toMatchObject({ code: "BAD_REQUEST" });
    expect(lastStatus()).toBe(400);
  }
  expect(revalidatePaths).not.toHaveBeenCalled();
});

test("made-to-order sweep requires the admin secret and returns its counts", async () => {
  const sweepMadeToOrderDeliveries = mock(async () => ({
    checked: 1,
    repriced: 1,
    shipped: 0,
    failed: 0,
  }));
  const [error] = await safe(
    wireClient({
      authorization: `Bearer ${JOBS_SECRET}`,
      services: { sweepMadeToOrderDeliveries },
    }).admin.madeToOrder.sweep(),
  );
  expect(error).toMatchObject({ code: "UNAUTHORIZED" });
  expect(sweepMadeToOrderDeliveries).not.toHaveBeenCalled();

  const result = await wireClient({
    authorization: `Bearer ${secret}`,
    services: { sweepMadeToOrderDeliveries },
  }).admin.madeToOrder.sweep();
  expect(result).toEqual({ checked: 1, repriced: 1, shipped: 0, failed: 0 });
  expect(sweepMadeToOrderDeliveries).toHaveBeenCalledWith();
});
