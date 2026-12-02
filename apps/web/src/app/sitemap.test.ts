import { expect, test } from "bun:test";
import { GIFT_PICKER_PATH } from "@/lib/gift-picker";
import { MEANING_QUIZ_PATH } from "@/lib/meaning-quiz";
import { NEW_YEAR_PATH } from "@/lib/new-year";
import { OBEREG_PATH } from "@/lib/obereg";
import { RASKRASKA_PATH } from "@/lib/raskraska";
import { ELKA_KIT_PATH } from "./nabor-elka/_data";
import sitemap from "./sitemap";

// Тесты бегут без базы: в рантайме каталог бросает CatalogUnavailableError,
// чтобы деградация не попадала в ISR-кэш. Статические записи sitemap от базы
// не зависят — проверяем их в режиме сборки, где сбой базы деградирует мягко.
// Переменную ставим точечно на время вызова: bun исполняет все файлы в одном
// процессе, и глобальная мутация env протекает в чужие тесты.
async function sitemapAsBuild() {
  const saved = process.env.NEXT_PHASE;
  process.env.NEXT_PHASE = "phase-production-build";
  try {
    return await sitemap();
  } finally {
    if (saved === undefined) {
      delete process.env.NEXT_PHASE;
    } else {
      process.env.NEXT_PHASE = saved;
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
