import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";

mock.module("@/env", () => ({
  env: { OZON_CLIENT_ID: "client", OZON_API_KEY: "key" },
}));
const { fetchOzonCatalog } = await import("./api-client");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function productInfo(id: number) {
  return {
    id,
    offer_id: `offer-${id}`,
    name: `Товар ${id}`,
    price: "1000",
    currency_code: "RUB",
  };
}

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;
beforeEach(() => {
  fetchSpy = spyOn(globalThis, "fetch");
});
afterEach(() => fetchSpy.mockRestore());

test("paginates the product list and batches product details without total", async () => {
  const listBodies: Record<string, unknown>[] = [];
  const infoBodies: Record<string, unknown>[] = [];
  const attributeBodies: Record<string, unknown>[] = [];

  fetchSpy.mockImplementation(
    Object.assign(
      async (
        url: URL | RequestInfo,
        init: BunFetchRequestInit | RequestInit | undefined,
      ) => {
        const path = String(url);
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;

        if (path.endsWith("/v3/product/list")) {
          listBodies.push(body);
          const filter = body.filter as { visibility: string };
          if (filter.visibility === "ARCHIVED") {
            return json({
              result: {
                items: [{ product_id: 2001, offer_id: "offer-2001" }],
                total_items: 1,
                last_id: "archived-end",
              },
            });
          }
          if (body.last_id === "") {
            return json({
              result: {
                items: Array.from({ length: 1000 }, (_, index) => ({
                  product_id: index + 1,
                  offer_id: `offer-${index + 1}`,
                })),
                total_items: 1001,
                last_id: "active-cursor",
              },
            });
          }
          return json({
            result: {
              items: [{ product_id: 1001, offer_id: "offer-1001" }],
              total_items: 1001,
              last_id: "active-end",
            },
          });
        }

        if (path.endsWith("/v3/product/info/list")) {
          infoBodies.push(body);
          return json({
            items: (body.product_id as number[]).map(productInfo),
          });
        }

        if (path.endsWith("/v4/product/info/attributes")) {
          attributeBodies.push(body);
          return json({ result: [], last_id: "" });
        }

        throw new Error(`unexpected fetch: ${path}`);
      },
      { preconnect: fetch.preconnect },
    ),
  );

  const catalog = await fetchOzonCatalog();

  expect(catalog).toHaveLength(1002);
  const activeListBodies = listBodies.filter(
    (body) => (body.filter as { visibility: string }).visibility === "ALL",
  );
  expect(activeListBodies.map((body) => body.last_id)).toEqual([
    "",
    "active-cursor",
  ]);
  expect(activeListBodies[0]?.limit).toBe(1000);
  expect(
    infoBodies.map((body) => (body.product_id as number[]).length),
  ).toEqual([1000, 2]);
  expect(attributeBodies).toHaveLength(22);
  expect(
    attributeBodies.every(
      (body) =>
        (body.filter as { product_id: number[] }).product_id.length <= 100 &&
        body.limit === 100,
    ),
  ).toBe(true);
});
