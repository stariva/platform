import { test } from "bun:test";
import assert from "node:assert/strict";
import type { BlogPost } from "./blog/types";
import type { Product } from "./catalog/types";
import {
  articleMarkdown,
  blogIndexMarkdown,
  catalogIndexMarkdown,
  descriptionMarkdown,
  llmsFullTxt,
  llmsTxt,
  markdownHeaders,
  productMarkdown,
  productsJson,
  workshopsIndexMarkdown,
  workshopsJson,
} from "./llms";
import { formatPrice } from "./products";
import type { Workshop } from "./workshops-data";

const product: Product = {
  id: "lamp-1",
  slug: "lamp-1",
  name: "Абажур «Луна»",
  description:
    '<p>Хлопковый шнур &amp; ручное плетение.</p><p><strong>Характеристики</strong></p><ul><li>Диаметр 40 см</li></ul><p><a href="/catalog">Смотреть каталог</a></p>',
  shortDescription: "Светильник из хлопкового шнура",
  price: 20000,
  currency: "RUB",
  images: ["/images/lamp.jpg"],
  category: "interior",
  subcategory: "lampshades",
  ozonId: 123,
  ozonSku: 456,
  inStock: true,
  stockAvailable: 2,
  madeToOrder: true,
  material: "Хлопок",
  dimensions: "40 × 30 см",
};

const post: BlogPost = {
  slug: "test-post",
  title: "Как выбрать абажур",
  excerpt: "Короткий путеводитель",
  date: "2026-01-15",
  readTime: "5 мин",
  category: "Интерьер",
  coverImage: "/images/post.jpg",
  content: [
    { type: "paragraph", text: "Первый абзац." },
    { type: "heading", text: "Размер" },
    { type: "quote", text: "Свет создаёт настроение." },
    {
      type: "image",
      src: "/images/detail.jpg",
      alt: "Деталь плетения",
      caption: "Хлопковый шнур",
    },
    {
      type: "cta",
      text: "Модели для дома",
      href: "/abazhury",
      label: "Смотреть абажуры",
    },
  ],
};

const workshop: Workshop = {
  slug: "lamp-course",
  status: "published",
  title: "Абажур с нуля",
  subtitle: "Видеокурс",
  category: "lampshades",
  level: "beginner",
  price: 5000,
  duration: "2 ч",
  lessonsCount: 1,
  cover: "/images/course.jpg",
  previewImage: "/images/preview.jpg",
  description: "Учимся плести абажур.",
  whatYouLearn: ["Базовые узлы"],
  materials: ["Хлопковый шнур"],
  lessons: [
    {
      id: "lesson-1",
      title: "Подготовка",
      durationSeconds: 600,
      videoKey: "private/video.m3u8",
      free: true,
    },
  ],
  brief: { howTo: "", shops: [], outro: "", image: "" },
};

test("llms.txt follows the markdown index format", () => {
  const text = llmsTxt();
  assert.ok(text.startsWith("# Stariva\n\n> "));
  assert.ok(text.includes("Base URL: https://stariva.ru/"));
  assert.ok(text.includes("[products.json](/products.json)"));
  assert.ok(text.includes("[Блог](/blog/index.md)"));
  assert.ok(text.includes("## Правовые документы и контакты"));
});

test("llms-full combines public content under one markdown document", () => {
  const text = llmsFullTxt(
    [product],
    [workshop],
    [post],
    ["# О мастере\n\nОльга Карпычева плетёт макраме."],
  );
  assert.ok(text.startsWith("# Stariva — полный машиночитаемый корпус"));
  assert.ok(text.includes("[/products.json](/products.json)"));
  assert.ok(text.includes("## Карточки товаров"));
  assert.ok(text.includes("### Абажур «Луна»"));
  assert.ok(text.includes("### Абажур с нуля"));
  assert.ok(text.includes("### Как выбрать абажур"));
  assert.ok(text.includes("## Информационные страницы"));
  assert.ok(text.includes("### О мастере"));
  assert.ok(!text.includes("\n# Абажур «Луна»"));
});

test("section indexes use root-absolute machine-readable links", () => {
  assert.ok(
    catalogIndexMarkdown([product]).includes("[products.json](/products.json)"),
  );
  assert.ok(
    catalogIndexMarkdown([product]).includes(
      "[Готовые изделия](/catalog/v-nalichii)",
    ),
  );
  assert.ok(
    workshopsIndexMarkdown([workshop]).includes(
      "[workshops.json](/workshops.json)",
    ),
  );
  assert.ok(
    blogIndexMarkdown([post]).includes("[articles.json](/articles.json)"),
  );
});

test("markdown headers expose llms discovery and HTML canonical", () => {
  const headers = new Headers(markdownHeaders(300, "/blog/test-post"));
  assert.equal(headers.get("content-type"), "text/markdown; charset=utf-8");
  assert.equal(
    headers.get("cache-control"),
    "public, max-age=300, stale-while-revalidate=3600",
  );
  assert.match(headers.get("link") ?? "", /<\/llms\.txt>; rel="describedby"/);
  assert.match(
    headers.get("link") ?? "",
    /<https:\/\/stariva\.ru\/blog\/test-post>; rel="canonical"/,
  );

  const negotiated = new Headers(markdownHeaders(300, "/blog/test-post", true));
  assert.equal(negotiated.get("cache-control"), "private, no-store");
});

test("product descriptions become clean markdown", () => {
  const markdown = descriptionMarkdown(product.description);
  assert.ok(markdown.includes("Хлопковый шнур & ручное плетение."));
  assert.ok(markdown.includes("**Характеристики**"));
  assert.ok(markdown.includes("- Диаметр 40 см"));
  assert.ok(
    markdown.includes("[Смотреть каталог](https://stariva.ru/catalog)"),
  );
  assert.ok(!markdown.includes("<p>"));
});

test("product markdown contains facts and no shop chrome", () => {
  const markdown = productMarkdown(product);
  assert.ok(markdown.startsWith("# Абажур «Луна»"));
  assert.ok(markdown.includes(`- Цена: ${formatPrice(20000, "RUB")}`));
  assert.ok(markdown.includes("В наличии, 2 изделия"));
  assert.ok(markdown.includes("- Материал: Хлопок"));
  assert.ok(
    markdown.includes("Canonical: https://stariva.ru/catalog/interior/lamp-1"),
  );
  assert.ok(!markdown.includes("Перейти к содержимому"));
});

test("products JSON is machine-readable without internal marketplace keys", () => {
  const json = productsJson([product], new Date("2026-01-01T00:00:00Z"));
  assert.equal(json.generatedAt, "2026-01-01T00:00:00.000Z");
  const entry = json.products[0];
  if (!entry) throw new Error("missing product entry");
  assert.equal(entry.url, "https://stariva.ru/catalog/interior/lamp-1");
  assert.equal(
    entry.markdownUrl,
    "https://stariva.ru/catalog/interior/lamp-1/index.md",
  );
  assert.equal(entry.availability.status, "in_stock");
  assert.equal(entry.price.amount, 20000);
  assert.ok(!("ozonSku" in entry));
  assert.ok(!("ozonId" in entry));
});

test("article markdown keeps article structure and rewrites media URLs", () => {
  const markdown = articleMarkdown(post);
  assert.ok(markdown.includes("## Размер"));
  assert.ok(markdown.includes("> Свет создаёт настроение."));
  assert.ok(
    markdown.includes(
      "![Деталь плетения](https://stariva.ru/images/detail.jpg)",
    ),
  );
  assert.ok(
    markdown.includes("- [Смотреть абажуры](/abazhury): Модели для дома"),
  );
});

test("workshops JSON exposes public lessons without private media keys", () => {
  const json = workshopsJson([workshop], new Date("2026-01-01T00:00:00Z"));
  const entry = json.workshops[0];
  if (!entry) throw new Error("missing workshop entry");
  assert.equal(entry.lessons[0]?.title, "Подготовка");
  assert.equal(entry.lessons[0]?.freePreview, true);
  assert.ok(!("videoKey" in (entry.lessons[0] ?? {})));
  assert.equal(
    entry.markdownUrl,
    "https://stariva.ru/workshops/lamp-course/index.md",
  );
});
