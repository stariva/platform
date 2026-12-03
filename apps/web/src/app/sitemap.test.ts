import { expect, test } from "bun:test";
import { GIFT_PICKER_PATH } from "@/lib/gift-picker";
import { MEANING_QUIZ_PATH } from "@/lib/meaning-quiz";
import { NEW_YEAR_BUSINESS_PATH, NEW_YEAR_PATH } from "@/lib/new-year";
import { OBEREG_PATH } from "@/lib/obereg";
import { RASKRASKA_PATH } from "@/lib/raskraska";
import { ELKA_KIT_PATH } from "./nabor-elka/_data";
import sitemap from "./sitemap";

// Тесты бегут без базы: в рантайме каталог бросает CatalogUnavailableError,
// чтобы деградация не попадала в ISR-кэш. Статические записи sitemap от базы
// не зависят — проверяем их в compile-only режиме сборки с явным разрешением
// обхода базы. Переменные ставим точечно на время вызова: bun исполняет все
// файлы в одном процессе, и глобальная мутация env протекает в чужие тесты.
async function sitemapAsBuild() {
  const savedPhase = process.env.NEXT_PHASE;
  const savedAllow = process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB;
  process.env.NEXT_PHASE = "phase-production-build";
  process.env.CATALOG_ALLOW_BUILD_WITHOUT_DB = "true";
  try {
    return await sitemap();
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
}

test("лендинг набора для плетения ёлки есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const kitEntry = entries.find(
    (entry) => new URL(entry.url).pathname === ELKA_KIT_PATH,
  );
  expect(kitEntry).toBeDefined();
});

test("лендинг новогодних украшений есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === NEW_YEAR_PATH,
  );
  expect(entry).toBeDefined();
});

test("раздел новогодних украшений для бизнеса есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === NEW_YEAR_BUSINESS_PATH,
  );
  expect(entry).toBeDefined();
});

test("категория interior со страницами фигурок есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === "/catalog/interior",
  );
  expect(entry).toBeDefined();
});

test("игра «Оберег на 2027 год» есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === OBEREG_PATH,
  );
  expect(entry).toBeDefined();
});

test("игра-раскраска «Русская сказка» есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === RASKRASKA_PATH,
  );
  expect(entry).toBeDefined();
});

test("подбор подарка «Кому какой оберег» есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === GIFT_PICKER_PATH,
  );
  expect(entry).toBeDefined();
});

test("викторина «Угадай смысл» есть в sitemap", async () => {
  const entries = await sitemapAsBuild();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === MEANING_QUIZ_PATH,
  );
  expect(entry).toBeDefined();
});
