import assert from "node:assert/strict";
import { test } from "node:test";
import type { Product } from "@/lib/catalog/types";
import { ornamentSlug, ornaments } from "@/lib/new-year";
import { productMetaDescription, productMetaTitle } from "./product-seo";

const product = {
  name: "Туника макраме, бежевая",
  shortDescription: "Лёгкая туника из хлопкового шнура.",
} as Product;

test("prefers the SEO fields written in the admin", () => {
  const custom = {
    ...product,
    seoTitle: "Туника, купить",
    seoDescription: "Свой текст.",
  };
  assert.equal(productMetaTitle(custom), "Туника, купить");
  assert.equal(productMetaDescription(custom), "Свой текст.");
});

test("falls back to the name and the lead without the brand", () => {
  assert.equal(productMetaTitle(product), "Туника макраме, бежевая, купить");
  assert.equal(
    productMetaDescription(product),
    "Лёгкая туника из хлопкового шнура. Ручная работа, доставка по России.",
  );
});

test("keeps the fallback description snippet-sized", () => {
  const long = { ...product, shortDescription: "слово ".repeat(60).trim() };
  const description = productMetaDescription(long);
  assert.ok(description.length <= 160);
  assert.ok(description.endsWith("…"));
});

test("seasonal figurines still filed under planters get the printed tail", () => {
  const legacy = {
    ...product,
    slug: ornamentSlug(ornaments[0].id),
    subcategory: "planters",
  } as Product;
  assert.match(
    productMetaDescription(legacy),
    /Небьющиеся, печатаем за 1–2 дня/,
  );
  const planter = {
    ...product,
    slug: "kashpo",
    subcategory: "planters",
  } as Product;
  assert.match(productMetaDescription(planter), /Ручная работа/);
});

test("keeps an explicit seasonal lead time even when the lead is truncated", () => {
  const seasonal: Product = {
    ...product,
    subcategory: "ornaments",
    shortDescription: "слово ".repeat(33).trim(),
    leadTimeDays: { min: 2, max: 4 },
  };

  const description = productMetaDescription(seasonal);
  assert.ok(description.length <= 160);
  assert.match(description, /печатаем за 2–4 дня/);
  assert.doesNotMatch(description, /1–2 дня/);
});
