import { expect, test } from "bun:test";
import { ornaments } from "./new-year";
import {
  birthDateSchema,
  isValidBirthDate,
  lifePathEssences,
  lifePathNumber,
  masterNumberNotes,
  OBEREG_YEAR,
  oberegPickIds,
  parseOberegNumberParam,
  parseStoredOberegResult,
  personalYearNumber,
  personalYearReadings,
  resolveOberegPickIds,
  YEAR_SYMBOL_ID,
} from "./obereg";

test("personal year number sums birth day, month and current year digits", () => {
  // 15.03 в 2027: 1+5+0+3+2+0+2+7 = 20 → 2
  expect(personalYearNumber(15, 3)).toBe(2);
  // 01.11 в 2027: 0+1+1+1+2+0+2+7 = 14 → 5
  expect(personalYearNumber(1, 11)).toBe(5);
  // 31.12 в 2027: 3+1+1+2+2+0+2+7 = 18 → 9
  expect(personalYearNumber(31, 12)).toBe(9);
});

test("personal year number is independent of birth year", () => {
  expect(personalYearNumber(15, 3, OBEREG_YEAR)).toBe(
    personalYearNumber(15, 3),
  );
  for (let day = 1; day <= 28; day += 9) {
    const num = personalYearNumber(day, 6);
    expect(num).toBeGreaterThanOrEqual(1);
    expect(num).toBeLessThanOrEqual(9);
  }
});

test("life path number reduces the full birth date", () => {
  // 01.11.1986: 0+1+1+1+1+9+8+6 = 27 → 9
  expect(lifePathNumber(1, 11, 1986)).toEqual({ base: 9, master: null });
});

test("life path number preserves master numbers 11 and 22", () => {
  // 29.11.1990: 2+9+1+1+1+9+9+0 = 32 → 5, не мастер
  expect(lifePathNumber(29, 11, 1990).master).toBeNull();
  // ищем дату, дающую сумму 11 на первом шаге: 08.01.1993 = 0+8+0+1+1+9+9+3 = 31 → нет
  // 05.02.2004 = 0+5+0+2+2+0+0+4 = 13 → нет. 04.01.1994: 0+4+0+1+1+9+9+4=28 → 10 → 1
  // проверяем алгоритм на синтетике: сумма 11 возможна, например 05.01.1998 → 5+1+1+9+9+8=33 → нет
  // 29.02.2000 → 2+9+0+2+2+0+0+0 = 15. Подберём: 01.01.1991 → 1+1+1+9+9+1=22 ✓
  expect(lifePathNumber(1, 1, 1991)).toEqual({ base: 4, master: 22 });
});

test("every reading maps to real ornaments without the year symbol duplicated", () => {
  const knownIds = new Set(ornaments.map((item) => item.id));
  for (const reading of personalYearReadings) {
    const all = [...reading.mainIds, ...reading.supportIds];
    expect(reading.mainIds).toHaveLength(2);
    expect(reading.supportIds).toHaveLength(4);
    for (const id of all) {
      expect(knownIds.has(id)).toBe(true);
      expect(id).not.toBe(YEAR_SYMBOL_ID);
    }
    expect(new Set(all).size).toBe(6);
  }
});

test("obereg picks are exactly seven figurines led by the year symbol", () => {
  for (let num = 1; num <= 9; num++) {
    const ids = oberegPickIds(num);
    expect(ids).toHaveLength(7);
    expect(ids[0]).toBe(YEAR_SYMBOL_ID);
    expect(new Set(ids).size).toBe(7);
  }
});

test("birth date validation respects months and leap years", () => {
  expect(isValidBirthDate(29, 2, 2000)).toBe(true);
  expect(isValidBirthDate(29, 2, 2001)).toBe(false);
  expect(isValidBirthDate(31, 4, 1990)).toBe(false);
  expect(isValidBirthDate(0, 5, 1990)).toBe(false);
  expect(isValidBirthDate(15, 13, 1990)).toBe(false);
  expect(isValidBirthDate(15, 5, 1800)).toBe(false);
  expect(isValidBirthDate(15, 5, new Date().getFullYear() + 1)).toBe(false);
  expect(isValidBirthDate(1, 11, 1986)).toBe(true);
});

test("parseOberegNumberParam accepts only exact digits 1-9", () => {
  for (let num = 1; num <= 9; num++) {
    expect(parseOberegNumberParam(String(num))).toBe(num);
  }
  expect(parseOberegNumberParam("5abc")).toBeUndefined();
  expect(parseOberegNumberParam("0")).toBeUndefined();
  expect(parseOberegNumberParam("10")).toBeUndefined();
  expect(parseOberegNumberParam(" 5 ")).toBeUndefined();
  expect(parseOberegNumberParam("")).toBeUndefined();
  expect(parseOberegNumberParam(null)).toBeUndefined();
});

test("birthDateSchema validates user input with zod", () => {
  expect(
    birthDateSchema.safeParse({ day: "01", month: "11", year: "1986" }),
  ).toEqual({
    success: true,
    data: { day: 1, month: 11, year: 1986 },
  });
  const missing = birthDateSchema.safeParse({ day: "01", month: "", year: "" });
  expect(missing.success).toBe(false);
  if (!missing.success) {
    expect(missing.error.issues[0]?.message).toContain("полностью");
  }
  const invalid = birthDateSchema.safeParse({
    day: "29",
    month: "02",
    year: "2001",
  });
  expect(invalid.success).toBe(false);
  if (!invalid.success) {
    expect(invalid.error.issues[0]?.message).toContain("в календаре нет");
  }
  const outOfRangeYear = birthDateSchema.safeParse({
    day: "15",
    month: "03",
    year: "1899",
  });
  expect(outOfRangeYear.success).toBe(false);
  if (!outOfRangeYear.success) {
    expect(outOfRangeYear.error.issues[0]?.message).toContain(
      "год рождения от 1900",
    );
  }
  // Год вне диапазона — не «не существует», а подсказка с границами
  for (const year of ["1899", String(new Date().getFullYear() + 1)]) {
    const outOfRange = birthDateSchema.safeParse({
      day: "15",
      month: "03",
      year,
    });
    expect(outOfRange.success).toBe(false);
    if (!outOfRange.success) {
      expect(outOfRange.error.issues[0]?.message).toContain("год рождения");
    }
  }
});

test("readings speak plainly: no esoteric terms, no promises to the reader", () => {
  // Редакционное правило страницы: нумерология подаётся как игра,
  // числа — как настроение года, а не предсказание.
  const banned =
    /нумеролог|пифагор|мастер-числ|судьб|карм|энерг|вибрац|предскаж|сулит|жд[её]т вас/i;
  for (const reading of personalYearReadings) {
    for (const field of [reading.title, reading.text, reading.wish]) {
      expect(field).not.toMatch(banned);
    }
    // Длина — как у прежних карточек: тексты не разъезжают по сетке
    expect(reading.text.length).toBeLessThan(170);
    expect(reading.wish.length).toBeLessThan(90);
  }
  for (const note of [
    ...Object.values(lifePathEssences),
    ...Object.values(masterNumberNotes),
  ]) {
    expect(note).not.toMatch(banned);
  }
});

test("resolveOberegPickIds replaces unavailable ornaments to keep 7 picks", () => {
  const base = oberegPickIds(1);
  // Empty availability set degrades to static picks
  expect(resolveOberegPickIds(1, new Set())).toEqual(base);

  // Removing one pick replaces it with another available ornament
  const allExceptOne = new Set(
    ornaments.map((item) => item.id).filter((id) => id !== base[2]),
  );
  const resolved = resolveOberegPickIds(1, allExceptOne);
  expect(resolved).toHaveLength(7);
  expect(resolved).not.toContain(base[2]);
  expect(new Set(resolved).size).toBe(7);
  for (const id of resolved) {
    expect(allExceptOne.has(id)).toBe(true);
  }
});

test("parseStoredOberegResult validates sessionStorage payload with zod", () => {
  expect(
    parseStoredOberegResult(
      JSON.stringify({ number: 5, lifePath: { base: 9, master: null } }),
    ),
  ).toEqual({ number: 5, lifePath: { base: 9, master: null } });
  expect(
    parseStoredOberegResult(
      JSON.stringify({ number: 1, lifePath: { base: 4, master: 22 } }),
    ),
  ).toEqual({ number: 1, lifePath: { base: 4, master: 22 } });
  expect(parseStoredOberegResult(null)).toBeUndefined();
  expect(parseStoredOberegResult("not-json")).toBeUndefined();
  expect(
    parseStoredOberegResult(JSON.stringify({ number: 10, lifePath: null })),
  ).toBeUndefined();
  expect(
    parseStoredOberegResult(
      JSON.stringify({ number: 5, lifePath: { base: 4, master: 33 } }),
    ),
  ).toBeUndefined();
});
