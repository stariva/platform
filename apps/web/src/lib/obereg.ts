import { z } from "zod";
import { type Ornament, ornaments } from "./new-year";

/**
 * Игра-подборка «Оберег на 2027 год»: личное число года по дню и месяцу
 * рождения и число жизненного пути по полной дате. Это развлекательная
 * механика по мотивам пифагорейской нумерологии — честно говорим об этом
 * на странице. Подборка всегда включает козу как символ 2027 года,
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
  /** О чём этот год по числу — 2–3 фразы для карточки результата. */
  text: string;
  /** Пожелание, которое несёт подборка. */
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
    text: "Единица — год первопроходца: время начинать, решаться и идти первой. Всё, посаженное в этом году, даёт росток на годы вперёд.",
    wish: "Пусть звезда укажет верное направление, а лошадка понесёт по доброму пути.",
    mainIds: ["star", "loshadka"],
    supportIds: ["kozlik", "petukh", "balalaika", "shar"],
  },
  {
    number: 2,
    title: "Год союзов и лада",
    text: "Двойка — год близости: крепнут союзы, налаживаются отношения, в дом приходит согласие. Хороший год, чтобы беречь друг друга.",
    wish: "Пусть матрёшка сбережёт семью, а шар соберёт всех в один тёплый круг.",
    mainIds: ["matryoshka", "shar"],
    supportIds: ["house", "samovar", "varezhka", "bell"],
  },
  {
    number: 3,
    title: "Год радости и творчества",
    text: "Тройка — год праздника: легко даются идеи, спорится рукоделие, в доме звучит музыка и смех. Год, когда хочется делиться.",
    wish: "Пусть балалайка наполнит дом весельем, а петух встретит радость на пороге.",
    mainIds: ["balalaika", "petukh"],
    supportIds: ["bublik", "shar", "snowflake", "bell"],
  },
  {
    number: 4,
    title: "Год дома и порядка",
    text: "Четвёрка — год основания: время укрепить дом, навести порядок в делах и заложить устойчивость на будущее. Спокойный, надёжный год.",
    wish: "Пусть домик хранит тепло под вашей крышей, а резный наличник оберегает очаг.",
    mainIds: ["house", "window"],
    supportIds: ["samovar", "matryoshka", "bublik", "varezhka"],
  },
  {
    number: 5,
    title: "Год перемен и расширения",
    text: "Пятёрка — год движения: ждите перемен, новых дорог и неожиданных поворотов. Всё, что застоялось, приходит в движение.",
    wish: "Пусть козлик принесёт счастливые перемены, а лошадка — бодрость в пути.",
    mainIds: ["kozlik", "loshadka"],
    supportIds: ["star", "snowflake", "petukh", "balalaika"],
  },
  {
    number: 6,
    title: "Год заботы и красоты",
    text: "Шестёрка — год очага: в центре — семья, уют и забота о близких. Хороший год, чтобы украшать дом и дарить тепло.",
    wish: "Пусть варежка согреет бережными объятиями, а кокошник добавит дому красоты.",
    mainIds: ["varezhka", "kokoshnik"],
    supportIds: ["matryoshka", "house", "samovar", "shar"],
  },
  {
    number: 7,
    title: "Год смыслов и тишины",
    text: "Семёрка — год внутреннего пути: время для заветных желаний, тихих радостей и вещей со смыслом. Меньше суеты — больше настоящего.",
    wish: "Пусть звезда оберегает заветное желание, а снежинка откроет чистый лист.",
    mainIds: ["star", "snowflake"],
    supportIds: ["window", "kokoshnik", "bell", "samovar"],
  },
  {
    number: 8,
    title: "Год достатка и изобилия",
    text: "Восьмёрка — год урожая: дела приносят плоды, дом наполняется достатком. Хороший год для больших покупок и щедрых подарков.",
    wish: "Пусть петух стережёт достаток, а баранка принесёт изобилие к столу.",
    mainIds: ["petukh", "bublik"],
    supportIds: ["samovar", "house", "loshadka", "shar"],
  },
  {
    number: 9,
    title: "Год дарения и завершения",
    text: "Девятка — год смысла: время делиться, благодарить и завершать старое красиво. Самый тёплый год для подарков близким.",
    wish: "Пусть колокольчик принесёт добрые вести, а шар соберёт семью в единый круг.",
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

/** Одна фраза о числе жизненного пути — вторая строка результата. */
export const lifePathEssences: Record<number, string> = {
  1: "лидер и первопроходец — вам важно идти своим путём",
  2: "хранительница отношений — ваша сила в заботе и чуткости",
  3: "творец и вдохновитель — вы зажигаете людей вокруг",
  4: "созидатель — на вас держится дом и порядок",
  5: "искатель перемен — вам нужны движение и простор",
  6: "берегиня дома — вы про уют, красоту и семью",
  7: "мудрая наблюдательница — вам важны смыслы и тишина",
  8: "хозяйка дел — вы умеете превращать планы в достаток",
  9: "дарящая душа — ваше призвание — отдавать и вдохновлять",
};

export const masterNumberNotes: Record<11 | 22, string> = {
  11: "11 — мастер-число вдохновения: интуиция у вас сильнее логики, доверяйте ей",
  22: "22 — мастер-число созидания: вы способны воплощать большое",
};

/** Валидация даты рождения с учётом високосных лет. */
export function isValidBirthDate(
  day: number,
  month: number,
  year: number,
): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month)) return false;
  if (!Number.isInteger(year)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  if (year < 1900 || year > new Date().getFullYear()) return false;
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
const INVALID_CALENDAR_DATE_ERROR =
  "Такой даты в календаре нет — проверьте день и месяц";
const invalidBirthYearError = () =>
  `Укажите год рождения от 1900 до ${new Date().getFullYear()}`;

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
    if (year < 1900 || year > new Date().getFullYear()) {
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
