import { beforeEach, expect, mock, test } from "bun:test";
import type { OzonReviewSyncResult } from "@stariva/web-api/contract";
import type { StorefrontOzonReviewSyncResponse } from "../../../storefront";

let revalidate = async (_paths: string[]): Promise<boolean> => true;
const counts = (
  overrides: Partial<OzonReviewSyncResult> = {},
): OzonReviewSyncResult => ({
  scanned: 12,
  created: 2,
  updated: 1,
  skipped: 8,
  unlinked: 1,
  failed: 0,
  partial: false,
  ...overrides,
});
let sync = async (): Promise<StorefrontOzonReviewSyncResponse> => ({
  result: counts(),
  error: null,
  errorMessage: null,
});
mock.module("../../../storefront", () => ({
  notifyBoostyOrder: async () => false,
  issueBoostyReceipt: async () => false,
  pushStorefrontStockToOzon: async () => false,
  sweepStorefrontOzonDeliveries: async () => null,
  revalidateStorefront: (paths: string[]) => revalidate(paths),
  syncStorefrontOzonReviews: () => sync(),
}));

// Importing the procedure pulls the shared db helper; the handler itself uses only the storefront mock.
const originalUrl = process.env.POSTGRES_URL;
process.env.POSTGRES_URL ??= "postgres://postgres@localhost/review_sync_test";
const { syncOzon } = await import("./sync-ozon");
if (originalUrl === undefined) delete process.env.POSTGRES_URL;

const handler = syncOzon["~orpc"].handler;
const run = () =>
  handler({
    context: {} as unknown as Parameters<typeof handler>[0]["context"],
    input: undefined,
    path: [],
    procedure: syncOzon,
    errors: {},
    lastEventId: undefined,
  });

beforeEach(() => {
  revalidate = async () => true;
  sync = async () => ({
    result: counts(),
    error: null,
    errorMessage: null,
  });
});

test("the sync button returns the storefront counts and refreshes changed review pages", async () => {
  expect(await run()).toEqual({
    ran: true,
    error: null,
    errorMessage: null,
    scanned: 12,
    created: 2,
    updated: 1,
    skipped: 8,
    unlinked: 1,
    failed: 0,
    partial: false,
    revalidated: true,
  });
});

test("an unchanged sync does not spend the storefront revalidation", async () => {
  sync = async () => ({
    result: counts({ created: 0, updated: 0, skipped: 12, unlinked: 0 }),
    error: null,
    errorMessage: null,
  });
  revalidate = async () => {
    throw new Error("must not revalidate");
  };
  expect(await run()).toMatchObject({ ran: true, revalidated: false });
});

test("a failed revalidation is reported without hiding the sync result", async () => {
  sync = async () => ({
    result: counts({ created: 1, updated: 0, unlinked: 0 }),
    error: null,
    errorMessage: null,
  });
  revalidate = async () => false;
  expect(await run()).toMatchObject({ ran: true, revalidated: false });
});

test("a partial write still revalidates the pages for reviews already saved", async () => {
  let revalidated = false;
  sync = async () => ({
    result: counts({ created: 1, updated: 0, failed: 2, partial: true }),
    error: null,
    errorMessage: null,
  });
  revalidate = async () => {
    revalidated = true;
    return true;
  };
  expect(await run()).toMatchObject({
    ran: true,
    partial: true,
    failed: 2,
    revalidated: true,
  });
  expect(revalidated).toBe(true);
});

test("the sync button reports an unreachable storefront instead of failing", async () => {
  sync = async () => ({
    result: null,
    error: "unreachable",
    errorMessage: "fetch failed",
  });
  expect(await run()).toEqual({
    ran: false,
    error: "unreachable",
    errorMessage: "fetch failed",
    scanned: 0,
    created: 0,
    updated: 0,
    skipped: 0,
    unlinked: 0,
    failed: 0,
    partial: false,
    revalidated: false,
  });
});

test("an Ozon rejection keeps its detailed request_failed type and message", async () => {
  sync = async () => ({
    result: null,
    error: "request_failed",
    errorMessage: "ozon_seller_request_failed_403: premium plus required",
  });
  expect(await run()).toMatchObject({
    ran: false,
    error: "request_failed",
    errorMessage: "ozon_seller_request_failed_403: premium plus required",
  });
});
