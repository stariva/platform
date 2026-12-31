import type { MetadataRoute } from "next";
import { SITE_URL as BASE_URL } from "@/lib/site-url";

const PRIVATE_OR_INTERACTIVE = [
  "/colors-demo",
  "/api/",
  "/account",
  "/sign-in",
  "/sign-up",
  "/magic-link",
  "/forgot-password",
  "/reset-password",
  "/unsubscribe/",
];

/**
 * AI-боты, которым публичный каталог и статьи доступны явно. Среди них есть
 * как обучающие краулеры (GPTBot, ClaudeBot), так и поисковые/пользовательские
 * получатели контента. Повторяем disallow в каждой именованной группе:
 * по RFC 9309 такой бот применяет свою группу и игнорирует группу `*`.
 */
const AI_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...AI_AGENTS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: PRIVATE_OR_INTERACTIVE,
      })),
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_OR_INTERACTIVE,
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: new URL(BASE_URL).hostname,
  };
}
