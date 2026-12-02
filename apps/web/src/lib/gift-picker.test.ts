import { expect, test } from "bun:test";
import {
  GIFT_BUDGETS,
  GIFT_RECIPIENTS,
  GIFT_WISHES,
  type GiftAnswers,
  giftAnswersParam,
  giftPickTitle,
  giftSetComposition,
  parseGiftAnswersParam,
  parseStoredGiftResult,
  recommendedSetSlug,
  resolveGiftPick,
  resolveGiftSevenIds,
} from "./gift-picker";
import { ornamentSets, ornaments } from "./new-year";

const allAnswers: GiftAnswers[] = GIFT_RECIPIENTS.flatMap((recipient) =>
  GIFT_WISHES.flatMap((wish) =>
    GIFT_BUDGETS.map((budget) => ({
      recipient: recipient.id,
      wish: wish.id,
      budget: budget.id,
    })),
  ),
);

test("every recipient/wish pair yields a seven of known unique ornaments", () => {
  const knownIds = new Set(ornaments.map((item) => item.id));
  for (const { recipient, wish } of allAnswers) {
    const ids = resolveGiftSevenIds(recipient, wish);
    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(7);
    for (const id of ids) expect(knownIds.has(id)).toBe(true);
    // Коза — символ года — есть в каждой семёрке.
    expect(ids).toContain("koza");
  }
});

test("unavailable ornaments are replaced keeping the seven complete", () => {
  const availableIds = new Set(
    ornaments
      .map((item) => item.id)
      .filter((id) => !["petukh", "bublik", "samovar"].includes(id)),
  );
  const ids = resolveGiftSevenIds("mame", "dostatok", availableIds);
  expect(ids).toHaveLength(7);
  expect(new Set(ids).size).toBe(7);
  for (const id of ids) expect(availableIds.has(id)).toBe(true);
  expect(ids).toContain("koza");
});

test("empty availability map falls back to the static seven", () => {
  const ids = resolveGiftSevenIds("pare", "lyubov", new Set());
  expect(ids).toHaveLength(7);
});

test("skromnyy budget always recommends the personal seven", () => {
  for (const answers of allAnswers) {
    if (answers.budget !== "skromnyy") continue;
    const result = resolveGiftPick(answers);
    expect(result.kind).toBe("seven");
    expect(result.setSlug).toBeUndefined();
    expect(result.sevenIds).toHaveLength(7);
  }
});

test("sredniy and torzhestvennyy budgets recommend known ready sets", () => {
  const knownSlugs = new Set(ornamentSets.map((set) => set.slug));
  for (const answers of allAnswers) {
    const slug = recommendedSetSlug(
      answers.recipient,
      answers.wish,
      answers.budget,
    );
    if (answers.budget === "skromnyy") {
      expect(slug).toBeUndefined();
    } else {
      expect(slug).toBeDefined();
      expect(knownSlugs.has(slug as string)).toBe(true);
    }
  }
});

test("missing recommended set degrades to the personal seven", () => {
  const result = resolveGiftPick(
    { recipient: "mame", wish: "dom", budget: "sredniy" },
    { purchasableSetSlugs: new Set() },
  );
  expect(result.kind).toBe("seven");
  expect(result.setSlug).toBeUndefined();
  expect(result.sevenIds).toHaveLength(7);
});

test("pick flags whether the seven is complete and unchanged", () => {
  const answers: GiftAnswers = {
    recipient: "mame",
    wish: "dostatok",
    budget: "skromnyy",
  };
  const exact = resolveGiftPick(answers);
  expect(exact.sevenComplete).toBe(true);
  expect(exact.sevenExact).toBe(true);

  const replaced = resolveGiftPick(answers, {
    availableIds: new Set(
      ornaments.map((item) => item.id).filter((id) => id !== "petukh"),
    ),
  });
  expect(replaced.sevenComplete).toBe(true);
  expect(replaced.sevenExact).toBe(false);

  const partial = resolveGiftPick(answers, {
    availableIds: new Set(["koza", "petukh", "belka"]),
  });
  expect(partial.sevenIds).toHaveLength(3);
  expect(partial.sevenComplete).toBe(false);
  expect(partial.sevenExact).toBe(false);
});

test("torzhestvennyy budget picks the neutral set for a colleague", () => {
  expect(recommendedSetSlug("kollege", "dom", "torzhestvennyy")).toBe(
    "novogodniy-nabor-zimniy-les",
  );
  expect(recommendedSetSlug("mame", "dom", "torzhestvennyy")).toBe(
    "novogodniy-nabor-skazochniy-terem",
  );
});

test("share param round-trips and rejects garbage", () => {
  const answers: GiftAnswers = {
    recipient: "pare",
    wish: "lyubov",
    budget: "sredniy",
  };
  expect(parseGiftAnswersParam(giftAnswersParam(answers))).toEqual(answers);
  for (const value of [
    null,
    "",
    "mame",
    "mame-lyubov",
    "mame-lyubov-sredniy-extra",
    "sobe-lyubov-sredniy",
    "mame-dengi-sredniy",
    "mame-lyubov-bolshoy",
    "0",
    "a".repeat(80),
  ]) {
    expect(parseGiftAnswersParam(value)).toBeUndefined();
  }
});

test("stored result round-trips and rejects malformed payloads", () => {
  const answers: GiftAnswers = {
    recipient: "kollege",
    wish: "dostatok",
    budget: "skromnyy",
  };
  expect(parseStoredGiftResult(JSON.stringify(answers))).toEqual(answers);
  for (const raw of [
    null,
    "",
    "null",
    "{}",
    '{"recipient":"mame"}',
    '{"recipient":"sobe","wish":"dom","budget":"skromnyy"}',
    "not-json",
  ]) {
    expect(parseStoredGiftResult(raw)).toBeUndefined();
  }
});

test("gift pick title composes recipient and wish", () => {
  expect(
    giftPickTitle({ recipient: "mame", wish: "dostatok", budget: "skromnyy" }),
  ).toBe("Маме — достатка и удачи");
});

test("set composition exposes name, count and ornament ids", () => {
  const composition = giftSetComposition("novogodniy-nabor-zimniy-uyut");
  expect(composition?.name).toBe("Зимний уют");
  expect(composition?.count).toBe(7);
  expect(composition?.ids).toHaveLength(7);
  expect(giftSetComposition("unknown-slug")).toBeUndefined();
});
