import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProductRow } from "@stariva/db/schema";
import { YEAR_OBEREG_2027_SLUG } from "@/lib/new-year";
import { productRowToProduct } from "./product-row";

const row: ProductRow = {
  id: "p-1",
  slug: "abazhur-makrame-4756",
  name: "Абажур макраме",
  description: "<p>Первый абзац</p><p>Второй абзац</p>",
  category: "interior",
  subcategory: "lampshades",
  status: "published",
  price: 3_000_000,
  oldPrice: null,
  images: ["https://cdn1.ozone.ru/a.jpg"],
  material: null,
  color: null,
  dimensions: null,
  careInstructions: null,
  ideaAuthor: null,
  workshopSlug: null,
  sizes: [],
  bestFor: null,
  highlights: [],
  madeToOrder: true,
  leadTimeMinDays: null,
  leadTimeMaxDays: null,
  ozonProductId: 1_234_567_890,
  ozonOfferId: "Lustra_002",
  ozonSku: 4_804_740_135,
  stockAvailable: 0,
  stockSyncedAt: null,
  sellOnOzon: false,
  featured: false,
  sortOrder: 0,
  seoTitle: null,
  seoDescription: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

test("converts kopecks to rubles and fills storefront defaults", () => {
  const product = productRowToProduct(row);
  assert.equal(product.price, 30_000);
  assert.equal(product.oldPrice, undefined);
  assert.equal(product.material, "100% хлопок");
  assert.equal(product.sizes, undefined);
  assert.equal(product.bestFor, undefined);
  assert.equal(product.highlights, undefined);
  assert.equal(product.shortDescription, "Первый абзац. Второй абзац.");
  assert.equal(product.ozonUrl, "https://www.ozon.ru/product/4804740135");
  assert.equal(product.leadTimeDays, undefined);
});

test("is in stock only with free stock and a SKU for Ozon Delivery", () => {
  assert.equal(productRowToProduct(row).inStock, false);
  assert.equal(
    productRowToProduct({ ...row, stockAvailable: 2 }).inStock,
    true,
  );
  assert.equal(
    productRowToProduct({ ...row, stockAvailable: 2, ozonSku: null }).inStock,
    false,
  );
});

test("falls back to a placeholder image and exposes the lead time", () => {
  const product = productRowToProduct({
    ...row,
    images: [],
    leadTimeMinDays: 5,
    leadTimeMaxDays: 7,
  });
  assert.deepEqual(product.images, [
    "https://cdn.stariva.ru/site/images/catalog/placeholder.jpg",
  ]);
  assert.deepEqual(product.leadTimeDays, { min: 5, max: 7 });
});

test("uses collection art instead of the generic placeholder for New Year products", () => {
  assert.deepEqual(
    productRowToProduct({
      ...row,
      slug: "novogodnee-ukrashenie-ptitsa",
      subcategory: "ornaments",
      images: [],
    }).images,
    ["/images/new-year/ptitsa.png"],
  );
  assert.deepEqual(
    productRowToProduct({
      ...row,
      slug: "novogodniy-nabor-zimniy-les",
      subcategory: "ornament_sets",
      images: [],
    }).images,
    ["/images/new-year/winter-forest-set.png"],
  );
});

test("passes the showcase texts through", () => {
  const product = productRowToProduct({
    ...row,
    bestFor: "Гостиная, лобби отеля",
    highlights: ["Заметна с порога", "Без сверления"],
  });
  assert.equal(product.bestFor, "Гостиная, лобби отеля");
  assert.deepEqual(product.highlights, ["Заметна с порога", "Без сверления"]);
});

test("does not show material for printed New Year subcategories", () => {
  for (const subcategory of [
    "ornaments",
    "ornament_sets",
    "gift_boxes",
  ] as const) {
    const product = productRowToProduct({ ...row, subcategory });
    assert.equal(product.material, undefined);
  }
  // Даже явно заданный в базе материал для новогодних товаров не выводим
  const explicit = productRowToProduct({
    ...row,
    subcategory: "ornaments",
    material: "Фотополимер",
  });
  assert.equal(explicit.material, undefined);
  // Для плетёных изделий фолбэк остаётся
  assert.equal(
    productRowToProduct({ ...row, subcategory: "lampshades" }).material,
    "100% хлопок",
  );
});

test("uses checkout lead time for legacy seasonal products, without changing other planters", () => {
  const legacyRow = {
    ...row,
    subcategory: "planters",
    leadTimeMinDays: 2,
    leadTimeMaxDays: 4,
  } as const;

  for (const slug of [
    YEAR_OBEREG_2027_SLUG,
    "novogodnee-ukrashenie-ptitsa",
    "novogodniy-nabor-zimniy-les",
    "novogodnyaya-podarochnaya-korobka",
  ]) {
    assert.deepEqual(productRowToProduct({ ...legacyRow, slug }).leadTimeDays, {
      min: 1,
      max: 2,
    });
  }
  assert.deepEqual(
    productRowToProduct({ ...legacyRow, slug: "kashpo" }).leadTimeDays,
    { min: 2, max: 4 },
  );
  assert.deepEqual(
    productRowToProduct({
      ...legacyRow,
      slug: YEAR_OBEREG_2027_SLUG,
      leadTimeMinDays: null,
      leadTimeMaxDays: null,
    }).leadTimeDays,
    { min: 1, max: 2 },
  );
});
