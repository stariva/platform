import { mock, test } from "bun:test";
import assert from "node:assert/strict";
import type { Product, Review } from "./types";

const review = (overrides: Partial<Review>): Review => ({
  id: "r",
  rating: 5,
  text: "Хороший отзыв",
  date: "2026-09-01T00:00:00.000Z",
  reviewerName: "Анна К.",
  productIds: [],
  photos: [],
  source: "ozon",
  ...overrides,
});

const publishedReviews: Review[] = [
  review({
    id: "belt-old",
    productOfferId: "BELT_002",
    productIds: ["belt-cream"],
    productTitle: "Пояс",
    date: "2026-08-01T00:00:00.000Z",
  }),
  review({
    id: "belt-new",
    productOfferId: "BELT_002",
    productIds: ["belt-cream"],
    productTitle: "Пояс",
    rating: 3,
    date: "2026-09-01T00:00:00.000Z",
  }),
  review({
    id: "bag",
    productOfferId: "BAG_001",
    productIds: ["bag-white"],
    productTitle: "Сумка",
    photos: ["https://cdn.example/a.jpg"],
  }),
];
const fetchReviews = mock(async (): Promise<Review[]> => publishedReviews);
const fetchProducts = mock(async (): Promise<Product[] | null> => null);

mock.module("./products-db", () => ({
  fetchPublishedProducts: async () => {
    const products = await fetchProducts();
    if (products === null) throw new Error("db_unavailable");
    return products;
  },
}));
mock.module("./reviews-db", () => ({
  fetchPublishedReviews: fetchReviews,
}));

const {
  getProducts,
  getProductsResult,
  getInStockProducts,
  getInStockProductsResult,
  getReviews,
  getWorkshopReviews,
  getProductByStaleSlug,
  getRatingSummary,
  summarizeRatings,
  CatalogUnavailableError,
} = await import("./service");

const product: Product = {
  id: "lamp-1",
  slug: "lamp-1",
  name: "Абажур",
  description: "",
  shortDescription: "",
  price: 20000,
  currency: "RUB",
  images: [],
  category: "interior",
  subcategory: "lampshades",
  inStock: true,
  stockAvailable: 1,
  madeToOrder: true,
  ozonSku: 1234,
  material: "Хлопок",
};

test("an empty catalog is a successful result, not an error", async () => {
  fetchProducts.mockResolvedValue([]);
  const expected = { products: [], status: "available" };
  assert.deepEqual(await getProductsResult(), expected);
  assert.deepEqual(await getInStockProductsResult(), expected);
  assert.deepEqual(await getProducts(), []);
  assert.deepEqual(await getInStockProducts(), []);
});

test("a database failure throws in runtime so degraded renders never enter the ISR cache", async () => {
  const savedPhase = process.env.NEXT_PHASE;
  delete process.env.NEXT_PHASE;
  try {
    fetchProducts.mockResolvedValue(null);
    await assert.rejects(getProductsResult(), CatalogUnavailableError);
  } finally {
    if (savedPhase !== undefined) process.env.NEXT_PHASE = savedPhase;
  }
});

test("during a production build a database failure throws by default so release cannot bake a degraded catalog", async () => {
  const savedPhase = process.env.NEXT_PHASE;
  const savedAllow = process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB;
  process.env.NEXT_PHASE = "phase-production-build";
  delete process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB;
  try {
    fetchProducts.mockResolvedValue(null);
    await assert.rejects(getProductsResult(), CatalogUnavailableError);
  } finally {
    if (savedPhase === undefined) {
      delete process.env.NEXT_PHASE;
    } else {
      process.env.NEXT_PHASE = savedPhase;
    }
    if (savedAllow === undefined) {
      delete process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB;
    } else {
      process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB = savedAllow;
    }
  }
});

test("compile-only builds may explicitly allow an empty catalog without a database", async () => {
  const savedPhase = process.env.NEXT_PHASE;
  const savedAllow = process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB;
  process.env.NEXT_PHASE = "phase-production-build";
  process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB = "true";
  try {
    fetchProducts.mockResolvedValue(null);
    assert.deepEqual(await getProductsResult(), {
      products: [],
      status: "unavailable",
    });
  } finally {
    if (savedPhase === undefined) {
      delete process.env.NEXT_PHASE;
    } else {
      process.env.NEXT_PHASE = savedPhase;
    }
    if (savedAllow === undefined) {
      delete process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB;
    } else {
      process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB = savedAllow;
    }
  }
});

test("in-stock results filter purchasable products and retain catalog availability", async () => {
  const unavailableProducts: Product[] = [
    { ...product, id: "sold-out", inStock: false },
    { ...product, id: "no-sku", ozonSku: undefined },
    // Одежду готовой не продаём
    { ...product, id: "clothes", category: "clothes" },
  ];
  const products = [product, ...unavailableProducts];
  fetchProducts.mockResolvedValue(products);
  assert.deepEqual(await getProductsResult(), {
    products,
    status: "available",
  });
  assert.deepEqual(await getProducts(), products);
  assert.deepEqual(await getInStockProductsResult(), {
    products: [product],
    status: "available",
  });
  assert.deepEqual(await getInStockProducts(), [product]);

  fetchProducts.mockResolvedValue(unavailableProducts);
  assert.deepEqual(await getInStockProductsResult(), {
    products: [],
    status: "available",
  });
});

test("a renamed product is found by its old slug's Ozon ID tail, if the tail is unique", async () => {
  const renamed = { ...product, slug: "servirovochnye-salfetki-6892" };
  const other = { ...product, id: "other", slug: "abazhur-4756" };
  fetchProducts.mockResolvedValue([renamed, other]);
  assert.equal(await getProductByStaleSlug("pleysmaty-6892"), renamed);
  assert.equal(await getProductByStaleSlug(`${"a".repeat(195)}-6892`), renamed);
  assert.equal(await getProductByStaleSlug("pleysmaty-0001"), undefined);
  assert.equal(await getProductByStaleSlug("no-tail"), undefined);

  fetchProducts.mockResolvedValue([renamed, { ...other, slug: "poyas-6892" }]);
  assert.equal(await getProductByStaleSlug("pleysmaty-6892"), undefined);
});

test("invalid stale slugs do not look up products even when the Ozon ID tail matches", async () => {
  fetchProducts.mockResolvedValue([
    { ...product, slug: "servirovochnye-salfetki-6892" },
  ]);
  fetchProducts.mockClear();

  for (const slug of [
    "",
    "-6892",
    "../pleysmaty-6892",
    "foo/pleysmaty-6892",
    "pleysmaty%2F-6892",
    "pleysmaty?-6892",
    "pleysmaty#-6892",
    "Плейсматы-6892",
    "Pleysmaty-6892",
    " pleysmaty-6892",
    "pleysmaty -6892",
    "pleysmaty-6892\n",
    "pleysmaty_-6892",
    "pleysmaty--6892",
    `${"a".repeat(196)}-6892`,
  ]) {
    assert.equal(await getProductByStaleSlug(slug), undefined, slug);
  }
  assert.equal(fetchProducts.mock.calls.length, 0);
});

test("product reviews contain only that product, newest first", async () => {
  const reviews = await getReviews({ productId: "belt-cream" });
  assert.deepEqual(
    reviews.map((r) => r.id),
    ["belt-new", "belt-old"],
  );
  assert.deepEqual(await getReviews({ productId: "unknown-product" }), []);
});

test("a review linked to several products shows on each of them", async () => {
  const elka = review({
    id: "elka",
    source: "avito",
    productIds: ["elka-beige", "elka-khaki"],
  });
  for (const productId of ["elka-beige", "elka-khaki"]) {
    fetchReviews.mockResolvedValueOnce([elka]);
    assert.deepEqual(
      (await getReviews({ productId })).map((r) => r.id),
      ["elka"],
    );
  }
});

test("store-wide reviews put media reviews first and spread products", async () => {
  const reviews = await getReviews();
  assert.deepEqual(
    reviews.map((r) => r.id),
    ["bag", "belt-old", "belt-new"],
  );
});

test("a video review ranks like a photo review in store-wide reviews", async () => {
  fetchReviews.mockResolvedValueOnce([
    review({
      id: "plain",
      rating: 5,
      text: "Очень хороший отзыв с длинным текстом",
    }),
    review({
      id: "video",
      rating: 5,
      text: "Очень хороший отзыв с длинным текстом",
      videos: [{ url: "https://cdn.example/review.mp4" }],
      date: "2026-08-01T00:00:00.000Z",
    }),
  ]);
  assert.deepEqual(
    (await getReviews()).map((r) => r.id),
    ["video", "plain"],
  );
});

test("workshop reviews stay out of store-wide product reviews", async () => {
  fetchReviews.mockResolvedValueOnce([
    ...publishedReviews,
    review({ id: "mk", source: "site", workshopSlug: "elka-makrame" }),
  ]);
  assert.deepEqual(
    (await getReviews()).map((r) => r.id),
    ["bag", "belt-old", "belt-new"],
  );
});

test("a workshop review never reaches a product card, even if linked", async () => {
  fetchReviews.mockResolvedValueOnce([
    review({ id: "belt", productIds: ["belt-cream"] }),
    review({
      id: "mk",
      source: "site",
      workshopSlug: "elka-makrame",
      productIds: ["belt-cream"],
    }),
  ]);
  assert.deepEqual(
    (await getReviews({ productId: "belt-cream" })).map((r) => r.id),
    ["belt"],
  );
});

test("workshop reviews: only this workshop, media reviews first", async () => {
  fetchReviews.mockResolvedValueOnce([
    review({
      id: "mk-new",
      source: "site",
      workshopSlug: "elka-makrame",
      date: "2026-11-05T00:00:00.000Z",
    }),
    review({
      id: "mk-video",
      source: "site",
      workshopSlug: "elka-makrame",
      videos: [{ url: "https://cdn.example/elka.mp4" }],
      date: "2026-11-01T00:00:00.000Z",
    }),
    review({ id: "other", source: "site", workshopSlug: "gnome" }),
    review({ id: "belt" }),
  ]);
  assert.deepEqual(
    (await getWorkshopReviews("elka-makrame")).map((r) => r.id),
    ["mk-video", "mk-new"],
  );
});

test("rating summary uses the same set as displayed reviews", async () => {
  const reviews = await getReviews({ productId: "belt-cream" });
  assert.deepEqual(await getRatingSummary("belt-cream"), {
    count: reviews.length,
    average: reviews.reduce((total, r) => total + r.rating, 0) / reviews.length,
    sources: ["ozon"],
  });
  assert.equal(await getRatingSummary("unknown-product"), null);
});

test("rating summary lists marketplaces in a stable order", () => {
  const summary = summarizeRatings([
    review({ source: "site" }),
    review({ source: "avito" }),
    review({ source: "ozon" }),
  ]);
  assert.deepEqual(summary?.sources, ["ozon", "avito", "site"]);
  assert.equal(summarizeRatings([]), null);
});
