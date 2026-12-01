import { expect, test } from "bun:test";
import { NEW_YEAR_PATH } from "@/lib/new-year";
import { OBEREG_PATH } from "@/lib/obereg";
import { ELKA_KIT_PATH } from "./nabor-elka/_data";
import sitemap from "./sitemap";

test("лендинг набора для плетения ёлки есть в sitemap", async () => {
  const entries = await sitemap();
  const kitEntry = entries.find(
    (entry) => new URL(entry.url).pathname === ELKA_KIT_PATH,
  );
  expect(kitEntry).toBeDefined();
});

test("лендинг новогодних украшений есть в sitemap", async () => {
  const entries = await sitemap();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === NEW_YEAR_PATH,
  );
  expect(entry).toBeDefined();
});

test("категория interior со страницами фигурок есть в sitemap", async () => {
  const entries = await sitemap();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === "/catalog/interior",
  );
  expect(entry).toBeDefined();
});

test("игра «Оберег на 2027 год» есть в sitemap", async () => {
  const entries = await sitemap();
  const entry = entries.find(
    (item) => new URL(item.url).pathname === OBEREG_PATH,
  );
  expect(entry).toBeDefined();
});
