import { z } from "zod";
import { type Ornament, ornaments } from "./new-year";

/**
 * Игра-подборка «Оберег на 2027 год»: личное число года по дню и месяцу
 * рождения и число жизненного пути по полной дате. Это развлекательная
 * механика по мотивам пифагорейской нумерологии. В текстах страницы слово
 * «нумерология» не используем: подаём как игру, числа — как настроение года,
 * а не предсказание. Подборка всегда включает козу как символ 2027 года,
 * остальные шесть фигурок персональны; семь фигурок ровно заполняют
 * стандартный футляр-шкатулку.
 */

export const OBEREG_PATH = "/obereg-2027";
export const OBEREG_YEAR = 2027;

/** Символ года входит в каждую подборку независимо от числа. */
export const YEAR_SYMBOL_ID: Ornament["id"] = "koza";

function digitSum(value: number): number {
  let sum = 0;
  let rest = Math.abs(value);
  while (rest > 0) {
    sum += rest % 10;
    rest = Math.floor(rest / 10);
  }
  return sum;
}

function reduceToDigit(value: number): number {
  let current = value;
  while (current > 9) current = digitSum(current);
  return current;
}

/**
 * Личное число года: цифры дня и месяца рождения плюс цифры года,
 * свёрнутые до 1–9. Год рождения в этот расчёт не входит — личный год
 * одинаков для всех, родившихся в один день.
 */
export function personalYearNumber(
  day: number,
  month: number,
  year: number = OBEREG_YEAR,
): number {
  return reduceToDigit(digitSum(day) + digitSum(month) + digitSum(year));
}

/**
 * Число жизненного пути: все цифры полной даты рождения. Мастер-числа
 * 11 и 22 на последнем шаге не сворачиваем — у них особый смысл.
 */
export function lifePathNumber(
  day: number,
  month: number,
  year: number,
): { base: number; master: 11 | 22 | null } {
  let current = digitSum(day) + digitSum(month) + digitSum(year);
  while (current > 9) {
    if (current === 11 || current === 22) {
      return { base: reduceToDigit(current), master: current };
    }
    current = digitSum(current);
  }
  return { base: current, master: null };
}

export interface PersonalYearReading {
  number: number;
  /** Короткое имя года — «Год новых путей». */
  title: string;
  /** Настроение числа — 2–3 фразы для карточки результата; без обещаний будущего. */
  text: string;
  /** Смысл двух главных образов — заголовок над семью фигурками подборки. */
  wish: string;
  /** Два главных образа года — показываем крупно. */
  mainIds: Ornament["id"][];
  /** Четыре дополняющих образа — вместе с козой и главными дают 7. */
  supportIds: Ornament["id"][];
}

export const personalYearReadings: PersonalYearReading[] = [
  {
    number: 1,
    title: "Год новых путей",
    text: "Единица — символ первых шагов. Для тех, кто давно хочет взяться за что-то своё — пусть с малого, но уже в новом году.",
    wish: "Звезда — символ пути, а лошадка — напоминание, что дорога бывает в радость.",
    mainIds: ["star", "loshadka"],
    supportIds: ["kozlik", "petukh", "balalaika", "shar"],
  },
  {
    number: 2,
    title: "Год лада и согласия",
    text: "Двойка — это про двоих: созвониться с родными, помириться, позвать друзей на чай. Маленькие знаки внимания значат не меньше больших слов.",
    wish: "Матрёшка и шар — про крепкую семью и время, проведённое вместе.",
    mainIds: ["matryoshka", "shar"],
    supportIds: ["house", "samovar", "varezhka", "bell"],
  },
  {
    number: 3,
    title: "Год радости и творчества",
    text: "Тройка — для тех, кто любит мастерить, придумывать и собирать дома шумную компанию. Праздник, который легко сделать своими руками.",
    wish: "Балалайка — для веселья, петух — для хорошего настроения с утра.",
    mainIds: ["balalaika", "petukh"],
    supportIds: ["bublik", "shar", "snowflake", "bell"],
  },
  {
    number: 4,
    title: "Год дома и порядка",
    text: "Четвёрка — напоминание о простых вещах: разобрать шкаф, починить полку, посадить зелень на подоконник. Из таких мелочей складывается спокойный год.",
    wish: "Домик и резной наличник — про тепло под родной крышей.",
    mainIds: ["house", "window"],
    supportIds: ["samovar", "matryoshka", "bublik", "varezhka"],
  },
  {
    number: 5,
    title: "Год перемен и новых дорог",
    text: "Пятёрка — про тех, кому не сидится на месте. Хочется новых дорог и новых лиц — пусть даже это другой маршрут на выходных.",
    wish: "Козлик и лошадка — про задор и бодрость в дороге.",
    mainIds: ["kozlik", "loshadka"],
    supportIds: ["star", "snowflake", "petukh", "balalaika"],
  },
  {
    number: 6,
    title: "Год заботы и красоты",
    text: "Шестёрка — про дом, в котором хочется жить: тёплый плед, пирог, цветы на столе. Время позаботиться о близких — и о себе тоже.",
    wish: "Варежка — про заботу, кокошник — про красоту.",
    mainIds: ["varezhka", "kokoshnik"],
    supportIds: ["matryoshka", "house", "samovar", "shar"],
  },
  {
    number: 7,
    title: "Год тихих радостей",
    text: "Семёрка — про то, что важное бывает тихим: книга, снег за окном, разговор по душам. Время для желаний, которые давно откладывались.",
    wish: "Звезда — для заветного желания, снежинка — для чистого листа.",
    mainIds: ["star", "snowflake"],
    supportIds: ["window", "kokoshnik", "bell", "samovar"],
  },
  {
    number: 8,
    title: "Год щедрости и добрых плодов",
    text: "Восьмёрка — про щедрый стол: накрыть, позвать гостей, вручить подарок от души — и порадоваться вместе тому, что уже выросло.",
    wish: "Петух и баранка — про хлебосольный дом и тёплый приём.",
    mainIds: ["petukh", "bublik"],
    supportIds: ["samovar", "house", "loshadka", "shar"],
  },
  {
    number: 9,
    title: "Год подарков и благодарности",
    text: "Девятка — для тех, кто любит радовать близких и умеет говорить «спасибо»: подводить итоги года, вспоминать хорошее и собирать подарки.",
    wish: "Колокольчик и шар — про добрые вести и семью за одним столом.",
    mainIds: ["bell", "shar"],
    supportIds: ["star", "matryoshka", "varezhka", "snowflake"],
  },
];

export function readingForNumber(num: number): PersonalYearReading | undefined {
  return personalYearReadings.find((reading) => reading.number === num);
}

/** Персональная подборка: символ года, два главных и четыре дополняющих образа. */
export function oberegPickIds(num: number): Ornament["id"][] {
  const reading = readingForNumber(num);
  if (!reading) return [YEAR_SYMBOL_ID];
  return [YEAR_SYMBOL_ID, ...reading.mainIds, ...reading.supportIds];
}

/**
 * Подборка с учётом доступных к заказу фигурок: снятые с продажи позиции
 * заменяем другими доступными из коллекции, чтобы набор сохранил 7 фигурок.
 * Если каталог недоступен (пустой набор доступных), возвращаем статическую подборку.
 */
export function resolveOberegPickIds(
  num: number,
  availableIds?: ReadonlySet<Ornament["id"]>,
): Ornament["id"][] {
  const base = oberegPickIds(num);
  if (!availableIds || availableIds.size === 0) return base;
  const picks = base.filter((id) => availableIds.has(id));
  if (picks.length >= base.length) return picks;
  const chosen = new Set(picks);
  for (const ornament of ornaments) {
    if (picks.length >= base.length) break;
    if (availableIds.has(ornament.id) && !chosen.has(ornament.id)) {
      picks.push(ornament.id);
      chosen.add(ornament.id);
    }
  }
  return picks;
}

/**
 * Смысл числа по полной дате — вторая строка результата. Без рода (страницу
 * читают и женщины, и мужчины) и без утверждений о характере читателя.
 */
export const lifePathEssences: Record<number, string> = {
  1: "про тех, кто любит идти своим путём",
  2: "про умение беречь близкие отношения",
  3: "про радость, которой хочется делиться",
  4: "про надёжность и дом, в котором спокойно",
  5: "про любовь к переменам и простору",
  6: "про заботу, уют и красоту",
  7: "про тишину и внимание к важному",
  8: "про умение доводить дела до результата",
  9: "про щедрость и радость дарить",
};

/** Числа 11 и 22 на последнем шаге не сворачиваем — показываем как есть. */
export const masterNumberNotes: Record<11 | 22, string> = {
  11: "про чутьё и вдохновение",
  22: "про терпение и умение воплощать большие замыслы",
};

const MIN_BIRTH_YEAR = 1900;

function isBirthYearAllowed(year: number) {
  return year >= MIN_BIRTH_YEAR && year <= new Date().getFullYear();
}

/** Валидация даты рождения с учётом високосных лет. */
export function isValidBirthDate(
  day: number,
  month: number,
  year: number,
): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month)) return false;
  if (!Number.isInteger(year)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  if (!isBirthYearAllowed(year)) return false;
  const daysInMonth = new Date(year, month, 0).getDate();
  return day <= daysInMonth;
}

const oberegNumberParamSchema = z
  .string()
  .regex(/^[1-9]$/)
  .transform((value) => Number.parseInt(value, 10));

/** Число года из `?god=` ссылки с результатом; принимает строго 1–9. */
export function parseOberegNumberParam(
  value: string | null,
): number | undefined {
  const parsed = oberegNumberParamSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

const INCOMPLETE_DATE_ERROR =
  "Введите дату рождения полностью — день, месяц и год";
const INVALID_DATE_ERROR =
  "Такой даты не существует — проверьте день, месяц и год";
/**
 * Для года вне диапазона «такой даты не существует» звучит неверно —
 * подсказываем границы; для несуществующего дня отличаем от опечатки в месяце.
 */
const INVALID_CALENDAR_DATE_ERROR =
  "Такой даты в календаре нет — проверьте день и месяц";
const invalidBirthYearError = () =>
  `Укажите год рождения от ${MIN_BIRTH_YEAR} до ${new Date().getFullYear()}`;

/** Схема валидации даты рождения из формы игры. */
export const birthDateSchema = z
  .object({
    day: z
      .string()
      .trim()
      .min(1, INCOMPLETE_DATE_ERROR)
      .regex(/^\d{1,2}$/, INVALID_DATE_ERROR),
    month: z
      .string()
      .trim()
      .min(1, INCOMPLETE_DATE_ERROR)
      .regex(/^\d{1,2}$/, INVALID_DATE_ERROR),
    year: z
      .string()
      .trim()
      .min(1, INCOMPLETE_DATE_ERROR)
      .regex(/^\d{4}$/, INVALID_DATE_ERROR),
  })
  .transform(({ day, month, year }) => ({
    day: Number.parseInt(day, 10),
    month: Number.parseInt(month, 10),
    year: Number.parseInt(year, 10),
  }))
  .superRefine(({ day, month, year }, ctx) => {
    if (!isBirthYearAllowed(year)) {
      ctx.addIssue({ code: "custom", message: invalidBirthYearError() });
      return;
    }
    if (!isValidBirthDate(day, month, year)) {
      ctx.addIssue({ code: "custom", message: INVALID_CALENDAR_DATE_ERROR });
    }
  });

const storedOberegResultSchema = z.object({
  number: z.number().int().min(1).max(9),
  lifePath: z
    .object({
      base: z.number().int().min(1).max(9),
      master: z.union([z.literal(11), z.literal(22)]).nullable(),
    })
    .nullable(),
});

export type StoredOberegResult = z.infer<typeof storedOberegResultSchema>;

/** Разбор сохранённого результата из sessionStorage без даты рождения. */
export function parseStoredOberegResult(
  raw: string | null,
): StoredOberegResult | undefined {
  if (!raw) return undefined;
  try {
    const parsed = storedOberegResultSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
