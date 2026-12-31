import { describe, expect, test } from "bun:test";
import { BULK_DISCOUNT, MAX_ORDER_ITEMS } from "@/lib/b2b/order";
import { CONTACTS } from "@/lib/contacts";
import { PARTNER_TERMS } from "../partners/_data";
import {
  aboutMarkdown,
  b2bMarkdown,
  designersMarkdown,
  partnersMarkdown,
  photoshootsMarkdown,
  resortMarkdown,
  staticMarkdownPages,
} from "./static-pages";

describe("static information markdown pages", () => {
  test("expose canonical paths, facts and contact channels", () => {
    expect(aboutMarkdown()).toContain("Canonical: https://stariva.ru/about");
    expect(aboutMarkdown()).toContain("Ольга Карпычева");

    const b2b = b2bMarkdown();
    expect(b2b).toContain("Canonical: https://stariva.ru/b2b");
    expect(b2b).toContain(`${MAX_ORDER_ITEMS}`);
    expect(b2b).toContain(`${BULK_DISCOUNT.percent}%`);
    expect(b2b).toContain(CONTACTS.telegramUrl);

    expect(designersMarkdown()).toContain("Расчёт для сметы");
    expect(designersMarkdown()).toContain("Пожарные требования");
    expect(resortMarkdown()).toContain("Глэмпинг и домики");
    expect(partnersMarkdown()).toContain(
      `скидку ${PARTNER_TERMS.clientDiscount} на первый заказ`,
    );
    expect(photoshootsMarkdown()).toContain("Марокко");
    expect(photoshootsMarkdown()).toContain("7–14 дней");
  });

  test("cover every supported static markdown route", () => {
    expect(Object.keys(staticMarkdownPages).sort()).toEqual([
      "/about",
      "/b2b",
      "/designers",
      "/partners",
      "/photoshoots",
      "/resort",
    ]);
  });
});
