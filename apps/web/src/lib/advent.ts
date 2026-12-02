import { type Ornament, ornamentSlug, ornaments } from "./new-year";

/**
 * Адвент-календарь «14 окошек» — по числу фигурок набора «Сказочный терем».
 *
 * С 1 по 14 декабря каждый день открывается одно окошко: фигурка, история её
 * смысла и промокод дня. Промокоды живут в `promo_codes` (сид — скрипт
 * `src/scripts/seed-advent-promos.ts`) и действуют только в свои сутки по
 * Москве — это создаёт повод возвращаться каждый день, а не открыть всё разом.
 *
 * Контент — в коде, как и сама коллекция в `new-year.ts`: расписание меняется
 * деплоем, а витрина не зависит от доступности БД.
 */
export const ADVENT_PATH = "/advent";
export const ADVENT_YEAR = 2026;
export const ADVENT_DAYS_COUNT = 14;

/** Москва — всегда UTC+3, перехода на летнее время нет. */
const MOSCOW_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AdventDay {
  /** Номер окошка, он же — число декабря. */
  day: number;
  ornamentId: Ornament["id"];
  /** Короткая история дня: связывает фигурки в одну сказку про терем. */
  tale: string;
  promoCode: string;
  /** Скидка промокода дня, проценты. */
  discountPercent: number;
}

/**
 * Порядок — нарративный, а не по алфавиту: история начинается с самого терема
 * (домика), постепенно в нём появляются свет, гости и веселье, а финал —
 * петух, главный хранитель дома. Коза — символ 2027 года — ровно в середине,
 * на воскресенье первой недели.
 */
export const adventDays: AdventDay[] = [
  {
    day: 1,
    ornamentId: "house",
    tale: "В лесу на опушке стоял терем — маленький, резной, с тёплым светом в окнах. С него и начинается наша история.",
    promoCode: "TEREM01",
    discountPercent: 10,
  },
  {
    day: 2,
    ornamentId: "window",
    tale: "В тереме распахнулись ставни: резной наличник впустил в дом добро и уют.",
    promoCode: "TEREM02",
    discountPercent: 10,
  },
  {
    day: 3,
    ornamentId: "snowflake",
    tale: "Ночью выпал первый снег — чистый лист декабря, с которого начинается зимнее чудо.",
    promoCode: "TEREM03",
    discountPercent: 10,
  },
  {
    day: 4,
    ornamentId: "loshadka",
    tale: "По свежему снегу к терему прискакала узорная лошадка — привезла удачу в добрый путь.",
    promoCode: "TEREM04",
    discountPercent: 10,
  },
  {
    day: 5,
    ornamentId: "samovar",
    tale: "В доме поставили самовар: запахло чаем и долгими разговорами до темноты.",
    promoCode: "TEREM05",
    discountPercent: 10,
  },
  {
    day: 6,
    ornamentId: "koza",
    tale: "В первое воскресенье декабря к терему вышла нарядная коза — символ наступающего 2027 года заглянула в окно.",
    promoCode: "TEREM06",
    discountPercent: 10,
  },
  {
    day: 7,
    ornamentId: "bublik",
    tale: "К чаю подали баранки — символ круга жизни, который всегда возвращает домой.",
    promoCode: "TEREM07",
    discountPercent: 10,
  },
  {
    day: 8,
    ornamentId: "matryoshka",
    tale: "Матрёшка принесла в дом главное — крепкую семью и материнскую заботу.",
    promoCode: "TEREM08",
    discountPercent: 10,
  },
  {
    day: 9,
    ornamentId: "kokoshnik",
    tale: "Терем начал наряжаться к празднику: кокошник — о женской красоте и достоинстве.",
    promoCode: "TEREM09",
    discountPercent: 10,
  },
  {
    day: 10,
    ornamentId: "balalaika",
    tale: "Заиграла балалайка — в тереме начался настоящий святочный вечер.",
    promoCode: "TEREM10",
    discountPercent: 10,
  },
  {
    day: 11,
    ornamentId: "varezhka",
    tale: "Морозною ночью терем согревает тёплая варежка — пожелание бережных объятий.",
    promoCode: "TEREM11",
    discountPercent: 10,
  },
  {
    day: 12,
    ornamentId: "bell",
    tale: "Колокольчик звонко возвестил: скоро в доме случится чудо.",
    promoCode: "TEREM12",
    discountPercent: 10,
  },
  {
    day: 13,
    ornamentId: "shar",
    tale: "Ёлочный шар замкнул круг пожеланий — гармония и семейное единство.",
    promoCode: "TEREM13",
    discountPercent: 10,
  },
  {
    day: 14,
    ornamentId: "petukh",
    tale: "Финальный оберег — нарядный петух, защитник дома от невзгод. Все четырнадцать пожеланий собраны в тереме.",
    promoCode: "TEREM14",
    discountPercent: 14,
  },
];

const ornamentById = new Map(ornaments.map((item) => [item.id, item]));

/** Фигурка дня из коллекции `new-year.ts`: имя, смысл и описание. */
export function adventOrnament(day: AdventDay): Ornament {
  const ornament = ornamentById.get(day.ornamentId);
  if (!ornament) throw new Error(`unknown_ornament:${day.ornamentId}`);
  return ornament;
}

/** Ссылка на конфигуратор с предвыбранной фигуркой дня. */
export function adventOrnamentHref(day: AdventDay): string {
  return `/novogodnie-ukrasheniya?ornament=${ornamentSlug(day.ornamentId)}#configurator`;
}

/** Полночь по Москве в день `day` декабря — момент, когда окошко открывается. */
export function adventDayStartsAt(day: number): Date {
  return new Date(Date.UTC(ADVENT_YEAR, 11, day, 0, 0, 0) - MOSCOW_OFFSET_MS);
}

/** Конец суток дня `day` по Москве — промокод действует до этого момента. */
export function adventDayEndsAt(day: number): Date {
  return adventDayStartsAt(day + 1);
}

/** Календарная дата по Москве для момента `now`. */
export function moscowCalendarDate(now: Date): {
  year: number;
  month: number;
  day: number;
} {
  const shifted = new Date(now.getTime() + MOSCOW_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** Сколько окошек уже открыто к моменту `now` (0–14). */
export function adventUnlockedDays(now = new Date()): number {
  let unlocked = 0;
  for (const entry of adventDays) {
    if (adventDayStartsAt(entry.day).getTime() <= now.getTime()) {
      unlocked = entry.day;
    }
  }
  return unlocked;
}

export type AdventPhase = "upcoming" | "active" | "finished";

/** Фаза календаря: до 1 декабря, во время, после 14 декабря. */
export function adventPhase(now = new Date()): AdventPhase {
  if (now.getTime() < adventDayStartsAt(1).getTime()) return "upcoming";
  if (now.getTime() >= adventDayEndsAt(ADVENT_DAYS_COUNT).getTime()) {
    return "finished";
  }
  return "active";
}

/** Текущий день календаря (1–14) или null вне периода. */
export function adventCurrentDay(now = new Date()): number | null {
  if (adventPhase(now) !== "active") return null;
  return adventUnlockedDays(now);
}

/** Целое число суток до открытия первого окошка (для фазы «скоро»). */
export function adventDaysUntilStart(now = new Date()): number {
  return Math.max(
    0,
    Math.ceil((adventDayStartsAt(1).getTime() - now.getTime()) / DAY_MS),
  );
}

/** «1 день», «2 дня», «5 дней». */
export function pluralDays(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "день";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "дня";
  return "дней";
}

const decemberFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
});

/** «1 декабря» — подпись дня окошка. */
export function adventDayLabel(day: number): string {
  return decemberFormatter.format(new Date(Date.UTC(ADVENT_YEAR, 11, day, 12)));
}
