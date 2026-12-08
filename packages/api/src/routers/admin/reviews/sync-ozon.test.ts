import { expect, mock, test } from "bun:test";
import type { OzonReviewSyncResult } from "@stariva/web-api/contract";

let revalidate = async (_paths: string[]): Promise<boolean> => true;
let sync = async (): Promise<OzonReviewSyncResult | null> => ({
  scanned: 12,
  created: 2,
  updated: 1,
  skipped: 8,
  unlinked: 1,
  failed: 0,
});
mock.module("../../../storefront", () => ({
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

test("the sync button returns the storefront counts and refreshes changed review pages", async () => {
  expect(await run()).toEqual({
    ran: true,
    scanned: 12,
    created: 2,
    updated: 1,
    skipped: 8,
    unlinked: 1,
    failed: 0,
    revalidated: true,
  });
});

test("an unchanged sync does not spend the storefront revalidation", async () => {
  sync = async () => ({
    scanned: 12,
    created: 0,
    updated: 0,
    skipped: 12,
    unlinked: 0,
    failed: 0,
  });
  revalidate = async () => {
    throw new Error("must not revalidate");
  };
  expect(await run()).toMatchObject({ ran: true, revalidated: false });
});

test("a failed revalidation is reported without hiding the sync result", async () => {
  sync = async () => ({
    scanned: 12,
    created: 1,
    updated: 0,
    skipped: 11,
    unlinked: 0,
    failed: 0,
  });
  revalidate = async () => false;
  expect(await run()).toMatchObject({ ran: true, revalidated: false });
});

test("the sync button reports an unreachable storefront instead of failing", async () => {
  sync = async () => null;
  expect(await run()).toEqual({
    ran: false,
    scanned: 0,
    created: 0,
    updated: 0,
    skipped: 0,
    unlinked: 0,
    failed: 0,
    revalidated: false,
  });
});
