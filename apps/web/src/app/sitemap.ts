import type { MetadataRoute } from "next";
import { ADVENT_PATH } from "@/lib/advent";
import { blogPosts } from "@/lib/blog-data";
import { categories, getProducts } from "@/lib/catalog/service";
import { CATCH_GAME_PATH } from "@/lib/catch-game";
import { BIG_TREE_PATH, TREES_PATH, WORKSHOP_PATH } from "@/lib/elka/data";
import { GIFT_PICKER_PATH } from "@/lib/gift-picker";
import { IN_STOCK_HREF } from "@/lib/in-stock";
import { MEANING_QUIZ_PATH } from "@/lib/meaning-quiz";
import { NEW_YEAR_BUSINESS_PATH, NEW_YEAR_PATH } from "@/lib/new-year";
import { OBEREG_PATH } from "@/lib/obereg";
import { productHref } from "@/lib/products";
import { RASKRASKA_PATH } from "@/lib/raskraska";
import { SITE_URL as BASE_URL } from "@/lib/site-url";
import { TREE_GAME_PATH } from "@/lib/tree-dressing";
import { fetchPublishedWorkshops } from "@/lib/workshops/workshops-db";
import { absoluteImageUrl } from "@/lib/workshops-data";
import { GNOMES_PATH } from "./gnomy/_data";
import { ELKA_KIT_PATH } from "./nabor-elka/_data";

export const revalidate = 3600;

/** Собирает sitemap из статических страниц, категорий, товаров, статей и мастер-классов. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // ── Статические страницы ──────────────────────────────────────────────────
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}${NEW_YEAR_PATH}`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}${NEW_YEAR_BUSINESS_PATH}`,
      changeFrequency: "weekly",
      priority: 0.88,
    },
    {
      url: `${BASE_URL}${ADVENT_PATH}`,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}${OBEREG_PATH}`,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}${RASKRASKA_PATH}`,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}${GIFT_PICKER_PATH}`,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}${MEANING_QUIZ_PATH}`,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}${TREE_GAME_PATH}`,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}${CATCH_GAME_PATH}`,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    { url: `${BASE_URL}/abazhury`, changeFrequency: "weekly", priority: 0.9 },
    {
      url: `${BASE_URL}${WORKSHOP_PATH}`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}${TREES_PATH}`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}${BIG_TREE_PATH}`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}${ELKA_KIT_PATH}`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}${GNOMES_PATH}`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/catalog`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}${IN_STOCK_HREF}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}/workshops`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${BASE_URL}/blog`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/reviews`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/about`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/b2b`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.75,
    },
    {
      url: `${BASE_URL}/resort`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.75,
    },
    {
      url: `${BASE_URL}/designers`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.75,
    },
    {
      url: `${BASE_URL}/partners`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/offer`,
      lastModified: new Date(),
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  // ── Категории каталога ────────────────────────────────────────────────────
  const categoryPages: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${BASE_URL}/catalog/${cat.slug}`,
    lastModified: new Date(),
    changeFrequency: "daily" as const,
    priority: 0.85,
  }));

  // ── Товары ────────────────────────────────────────────────────────────────
  const products = await getProducts();
  const productPages: MetadataRoute.Sitemap = products.map((product) => {
    const firstImage = product.images[0];
    const imageUrl = firstImage?.startsWith("http")
      ? firstImage
      : firstImage
        ? `${BASE_URL}${firstImage}`
        : undefined;

    return {
      url: `${BASE_URL}${productHref(product)}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: product.featured ? 0.85 : 0.75,
      ...(imageUrl
        ? {
            images: [imageUrl],
          }
        : {}),
    };
  });

  // ── Статьи блога ──────────────────────────────────────────────────────────
  const blogPages: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: `${BASE_URL}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: "monthly" as const,
    // Новые статьи получают чуть выший приоритет
    priority: new Date(post.date) > new Date("2025-01-01") ? 0.7 : 0.6,
    images: [absoluteImageUrl(BASE_URL, post.coverImage)],
  }));

  // ── Мастер-классы ─────────────────────────────────────────────────────────
  const workshopPages: MetadataRoute.Sitemap = (
    await fetchPublishedWorkshops()
  ).map((workshop) => ({
    url: `${BASE_URL}/workshops/${workshop.slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: workshop.featured ? 0.8 : 0.7,
    images: [absoluteImageUrl(BASE_URL, workshop.cover)],
  }));

  return [
    ...staticPages,
    ...categoryPages,
    ...productPages,
    ...blogPages,
    ...workshopPages,
  ];
}
