import { describe, expect, test } from "bun:test";
import {
  ADVENT_DAYS_COUNT,
  adventCurrentDay,
  adventDayEndsAt,
  adventDayLabel,
  adventDayStartsAt,
  adventDays,
  adventDaysUntilStart,
  adventOrnament,
  adventOrnamentHref,
  adventPhase,
  adventUnlockedDays,
} from "./advent";
import { ornamentSets, ornaments } from "./new-year";

/** Момент по московскому календарю: `hour` — часы МСК в день `day` декабря. */
function msk(day: number, hour = 12, minute = 0, month = 11): Date {
  return new Date(Date.UTC(2026, month, day, hour - 3, minute));
}

describe("adventDays", () => {
  test("ровно 14 окошек, дни идут 1..14 без пропусков", () => {
    expect(adventDays).toHaveLength(ADVENT_DAYS_COUNT);
    expect(adventDays.map((entry) => entry.day)).toEqual(
      Array.from({ length: ADVENT_DAYS_COUNT }, (_, index) => index + 1),
    );
  });

  test("фигурки — в точности состав «Сказочного терема», каждая по разу", () => {
    const terem = ornamentSets.find(
      (set) => set.slug === "novogodniy-nabor-skazochniy-terem",
    );
    expect(terem).toBeDefined();
    expect([...adventDays.map((entry) => entry.ornamentId)].sort()).toEqual(
      [...(terem?.ids ?? [])].sort(),
    );
  });

  test("каждая фигурка существует в коллекции и имеет ссылку на конфигуратор", () => {
    for (const entry of adventDays) {
      const ornament = adventOrnament(entry);
      expect(ornaments).toContainEqual(ornament);
      expect(adventOrnamentHref(entry)).toContain(
        `ornament=novogodnee-ukrashenie-${entry.ornamentId}`,
      );
    }
  });

  test("промокоды уникальны, финальный день щедрее остальных", () => {
    const codes = adventDays.map((entry) => entry.promoCode);
    expect(new Set(codes).size).toBe(ADVENT_DAYS_COUNT);
    const finale = adventDays[ADVENT_DAYS_COUNT - 1];
    for (const entry of adventDays.slice(0, -1)) {
      expect(entry.discountPercent).toBeLessThan(finale?.discountPercent ?? 0);
    }
  });

  test("коза — символ 2027 года — выпадает на первое воскресенье декабря", () => {
    const koza = adventDays.find((entry) => entry.ornamentId === "koza");
    expect(koza?.day).toBe(6);
    expect(new Date(Date.UTC(2026, 11, 6)).getUTCDay()).toBe(0);
  });
});

describe("adventDayStartsAt", () => {
  test("окошко открывается в полночь по Москве", () => {
    expect(adventDayStartsAt(1).toISOString()).toBe("2026-11-30T21:00:00.000Z");
    expect(adventDayStartsAt(14).toISOString()).toBe(
      "2026-12-13T21:00:00.000Z",
    );
  });

  test("сутки дня заканчиваются ровно когда начинается следующий", () => {
    for (const entry of adventDays.slice(0, -1)) {
      expect(adventDayEndsAt(entry.day).getTime()).toBe(
        adventDayStartsAt(entry.day + 1).getTime(),
      );
    }
  });
});

describe("adventUnlockedDays", () => {
  test("до декабря ни одного окошка", () => {
    expect(adventUnlockedDays(new Date("2026-11-30T20:59:59.000Z"))).toBe(0);
    expect(adventUnlockedDays(new Date("2026-06-15T12:00:00.000Z"))).toBe(0);
  });

  test("первое окошко — ровно в полночь с 30 ноября на 1 декабря по Москве", () => {
    expect(adventUnlockedDays(new Date("2026-11-30T21:00:00.000Z"))).toBe(1);
    expect(adventUnlockedDays(msk(1, 0, 0))).toBe(1);
    expect(adventUnlockedDays(msk(1, 23, 59))).toBe(1);
    expect(adventUnlockedDays(msk(2, 0, 0))).toBe(2);
  });

  test("к концу периода открыты все 14", () => {
    expect(adventUnlockedDays(msk(14, 12))).toBe(14);
    expect(adventUnlockedDays(new Date("2027-01-10T00:00:00.000Z"))).toBe(14);
  });

  test("московская полночь, а не UTC: вечер 2 декабря по UTC — уже день 3", () => {
    // 21:30 UTC 2 декабря = 00:30 МСК 3 декабря
    expect(adventUnlockedDays(new Date("2026-12-02T21:30:00.000Z"))).toBe(3);
    // 20:30 UTC 2 декабря = 23:30 МСК 2 декабря — ещё день 2
    expect(adventUnlockedDays(new Date("2026-12-02T20:30:00.000Z"))).toBe(2);
  });
});

describe("adventPhase и adventCurrentDay", () => {
  test("до начала — upcoming без текущего дня", () => {
    const now = new Date("2026-11-15T12:00:00.000Z");
    expect(adventPhase(now)).toBe("upcoming");
    expect(adventCurrentDay(now)).toBeNull();
  });

  test("в период — active с номером текущего дня", () => {
    expect(adventPhase(msk(5, 10))).toBe("active");
    expect(adventCurrentDay(msk(5, 10))).toBe(5);
  });

  test("после полуночи с 14 на 15 декабря — finished", () => {
    expect(adventPhase(msk(14, 23, 59))).toBe("active");
    expect(adventPhase(msk(15, 0, 0))).toBe("finished");
    expect(adventCurrentDay(msk(15, 0, 0))).toBeNull();
    expect(adventPhase(new Date("2027-03-01T00:00:00.000Z"))).toBe("finished");
  });
});

describe("adventDaysUntilStart", () => {
  test("считает сутки до первого окошка", () => {
    expect(adventDaysUntilStart(new Date("2026-11-30T21:00:00.000Z"))).toBe(0);
    expect(adventDaysUntilStart(new Date("2026-11-30T10:00:00.000Z"))).toBe(1);
    expect(adventDaysUntilStart(new Date("2026-11-15T21:00:00.000Z"))).toBe(15);
  });
});

describe("adventDayLabel", () => {
  test("подпись «N декабря»", () => {
    expect(adventDayLabel(1)).toBe("1 декабря");
    expect(adventDayLabel(14)).toBe("14 декабря");
  });
});
