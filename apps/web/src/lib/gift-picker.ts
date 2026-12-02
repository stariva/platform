import { z } from "zod";
import {
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  type Ornament,
  ornamentSets,
  ornaments,
} from "./new-year";

/**
 * Подбор подарка «Кому какой оберег»: три вопроса — кому дарите, что
 * пожелать и какой бюджет — и готовая рекомендация. Это коммерческий
 * дублёр игр: без гадания, ответ сразу ведёт в набор или в конфигуратор
 * с предвыбранной семёркой. Ссылка с результатом кодирует ответы
 * в параметре `?k=<кому>-<пожелание>-<бюджет>`.
 */
export const GIFT_PICKER_PATH = "/komu-obereg";

export const GIFT_RECIPIENTS = [
  {
    id: "mame",
    label: "Маме или близкому человеку",
    hint: "тёплый личный подарок",
    /** Краткое имя для заголовка результата. */
    short: "Маме",
    /** Родительный падеж для текста: «подарок для мамы». */
    forWhom: "для мамы",
  },
  {
    id: "pare",
    label: "Паре или семье",
    hint: "общий оберег на дом",
    short: "Паре",
    forWhom: "для пары",
  },
  {
    id: "kollege",
    label: "Коллеге или партнёру",
    hint: "универсально и со вкусом",
    short: "Коллеге",
    forWhom: "для коллеги",
  },
] as const;

export const GIFT_WISHES = [
  {
    id: "dostatok",
    label: "Достатка и удачи",
    hint: "дом — полная чаша",
    /** Винительный падеж для заголовка: «пожелать достатка». */
    wish: "достатка и удачи",
  },
  {
    id: "lyubov",
    label: "Любви и тепла",
    hint: "забота и близость",
    wish: "любви и тепла",
  },
  {
    id: "dom",
    label: "Уюта и защиты дома",
    hint: "спокойный очаг",
    wish: "уюта и защиты дома",
  },
] as const;

export const GIFT_BUDGETS = [
  {
    id: "skromnyy",
    label: "Скромный",
    hint: "семёрка фигурок поштучно — свой состав",
  },
  {
    id: "sredniy",
    label: "Средний",
    hint: "готовый набор из семи образов",
  },
  {
    id: "torzhestvennyy",
    label: "Торжественный",
    hint: "большой набор — 10 или 14 фигурок",
  },
] as const;

export type GiftRecipient = (typeof GIFT_RECIPIENTS)[number]["id"];
export type GiftWish = (typeof GIFT_WISHES)[number]["id"];
export type GiftBudget = (typeof GIFT_BUDGETS)[number]["id"];

export interface GiftAnswers {
  recipient: GiftRecipient;
  wish: GiftWish;
  budget: GiftBudget;
}

interface GiftSeven {
  /** Семь образов коллекции под сочетание «кому + что пожелать». */
  ids: Ornament["id"][];
  /** Одна фраза — почему именно эти образы. */
  blurb: string;
}

/** Коза — символ 2027 года — есть в каждой семёрке, как и в игре «Оберег». */
const SEVENS: Record<GiftRecipient, Record<GiftWish, GiftSeven>> = {
  mame: {
    dostatok: {
      ids: [
        "koza",
        "petukh",
        "bublik",
        "belka",
        "samovar",
        "matryoshka",
        "kokoshnik",
      ],
      blurb:
        "Петух — достаток и защита от невзгод, баранка и белка — к полной чаше, самовар — к хлебосольному дому.",
    },
    lyubov: {
      ids: [
        "koza",
        "varezhka",
        "matryoshka",
        "shar",
        "kokoshnik",
        "samovar",
        "bell",
      ],
      blurb:
        "Варежка — бережные объятия, матрёшка и кокошник — забота и женская красота, шар — крепкая семья.",
    },
    dom: {
      ids: [
        "koza",
        "house",
        "window",
        "samovar",
        "varezhka",
        "matryoshka",
        "bublik",
      ],
      blurb:
        "Домик и резной наличник — хранители очага, самовар и варежка — тепло и забота под родной крышей.",
    },
  },
  pare: {
    dostatok: {
      ids: [
        "koza",
        "petukh",
        "bublik",
        "loshadka",
        "star",
        "belka",
        "balalaika",
      ],
      blurb:
        "Петух и баранка — достаток на двоих, лошадка и звезда — добрый путь и общая заветная мечта.",
    },
    lyubov: {
      ids: ["koza", "shar", "house", "samovar", "star", "bell", "varezhka"],
      blurb:
        "Шар — гармония пары, домик и самовар — вечера вдвоём за чаем, звезда — оберег общего желания.",
    },
    dom: {
      ids: [
        "koza",
        "house",
        "window",
        "samovar",
        "elka",
        "mishka",
        "snowflake",
      ],
      blurb:
        "Домик и наличник — крепкий общий дом, мишка — тепло и спокойная защита, ёлка — живая сила семьи.",
    },
  },
  kollege: {
    dostatok: {
      ids: ["koza", "petukh", "belka", "loshadka", "star", "bublik", "sova"],
      blurb:
        "Петух и белка — достаток и запасливость, лошадка со звездой — удача в делах и верный путь.",
    },
    lyubov: {
      ids: ["koza", "shar", "bell", "samovar", "ptitsa", "zayats", "snowflake"],
      blurb:
        "Шар — лад в коллективе, колокольчик и птица — добрые вести, самовар — душевные беседы за чаем.",
    },
    dom: {
      ids: ["koza", "house", "window", "elka", "snowflake", "star", "bell"],
      blurb:
        "Домик и наличник — спокойный очаг, ёлка и снежинка — обновление и чистый лист в новом году.",
    },
  },
};

/**
 * Готовые семёрки под пожелание — для среднего бюджета рекомендуем набор
 * коллекции, а не ручную сборку: меньше шагов до покупки.
 */
const READY_SET_FOR_WISH: Record<GiftWish, string> = {
  dostatok: "novogodniy-nabor-russkaya-skazka",
  lyubov: "novogodniy-nabor-zimniy-uyut",
  dom: "novogodniy-nabor-zimniy-uyut",
};

/**
 * Торжественный бюджет — большие наборы. Коллеге предлагаем «Зимний лес»:
 * сине-белый и нейтральный; близким — «Сказочный терем» со всеми пожеланиями.
 */
const BIG_SET_FOR_RECIPIENT: Record<GiftRecipient, string> = {
  mame: "novogodniy-nabor-skazochniy-terem",
  pare: "novogodniy-nabor-skazochniy-terem",
  kollege: "novogodniy-nabor-zimniy-les",
};

/** Какой готовый набор рекомендует бюджет; для скромного — только семёрка. */
export function recommendedSetSlug(
  recipient: GiftRecipient,
  wish: GiftWish,
  budget: GiftBudget,
): string | undefined {
  if (budget === "skromnyy") return undefined;
  if (budget === "sredniy") return READY_SET_FOR_WISH[wish];
  return BIG_SET_FOR_RECIPIENT[recipient];
}

/** Персональная семёрка по ответам, без учёта наличия. */
export function giftSevenIds(
  recipient: GiftRecipient,
  wish: GiftWish,
): Ornament["id"][] {
  return [...SEVENS[recipient][wish].ids];
}

export function giftSevenBlurb(
  recipient: GiftRecipient,
  wish: GiftWish,
): string {
  return SEVENS[recipient][wish].blurb;
}

/**
 * Семёрка с учётом доступных к заказу фигурок: снятые с продажи заменяем
 * доступными из коллекции, чтобы состав сохранил семь образов. Пустой
 * набор доступных — каталог недоступен, возвращаем статическую подборку.
 */
export function resolveGiftSevenIds(
  recipient: GiftRecipient,
  wish: GiftWish,
  availableIds?: ReadonlySet<Ornament["id"]>,
): Ornament["id"][] {
  const base = giftSevenIds(recipient, wish);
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

export interface GiftPickResult extends GiftAnswers {
  /** Что показываем главным: готовый набор или персональная семёрка. */
  kind: "set" | "seven";
  /** Slug готового набора, если он рекомендован и доступен к заказу. */
  setSlug?: string;
  /** Персональная семёрка — альтернатива набору и запасной вариант. */
  sevenIds: Ornament["id"][];
  /**
   * Доступных фигурок хватает на минимальный заказ. Иначе подборка
   * неполная: конфигуратор попросит дополнить её до семи.
   */
  sevenComplete: boolean;
  /** Состав совпадает с исходной семёркой — её пояснение `blurb` верно. */
  sevenExact: boolean;
}

/**
 * Рекомендация по ответам. Если рекомендованного набора нет в продаже,
 * честно деградируем к персональной семёрке — она всегда собирается
 * из доступных фигурок.
 */
export function resolveGiftPick(
  answers: GiftAnswers,
  options?: {
    availableIds?: ReadonlySet<Ornament["id"]>;
    purchasableSetSlugs?: ReadonlySet<string>;
  },
): GiftPickResult {
  const sevenIds = resolveGiftSevenIds(
    answers.recipient,
    answers.wish,
    options?.availableIds,
  );
  const wanted = recommendedSetSlug(
    answers.recipient,
    answers.wish,
    answers.budget,
  );
  const setSlug =
    wanted &&
    (!options?.purchasableSetSlugs || options.purchasableSetSlugs.has(wanted))
      ? wanted
      : undefined;
  const baseIds = giftSevenIds(answers.recipient, answers.wish);
  return {
    ...answers,
    kind: setSlug ? "set" : "seven",
    setSlug,
    sevenIds,
    sevenComplete: sevenIds.length >= MIN_NEW_YEAR_ORNAMENT_QUANTITY,
    sevenExact:
      sevenIds.length === baseIds.length &&
      sevenIds.every((id, index) => id === baseIds[index]),
  };
}

const recipientSchema = z.enum(GIFT_RECIPIENTS.map((item) => item.id));
const wishSchema = z.enum(GIFT_WISHES.map((item) => item.id));
const budgetSchema = z.enum(GIFT_BUDGETS.map((item) => item.id));

const giftAnswersParamSchema = z
  .string()
  .max(60)
  .transform((value) => value.split("-"))
  .pipe(z.tuple([recipientSchema, wishSchema, budgetSchema]));

/**
 * Ответы из `?k=mame-lyubov-sredniy` ссылки с результатом;
 * мусор и неполные значения отбрасываем.
 */
export function parseGiftAnswersParam(
  value: string | null,
): GiftAnswers | undefined {
  const parsed = giftAnswersParamSchema.safeParse(value);
  if (!parsed.success) return undefined;
  const [recipient, wish, budget] = parsed.data;
  return { recipient, wish, budget };
}

export function giftAnswersParam(answers: GiftAnswers): string {
  return `${answers.recipient}-${answers.wish}-${answers.budget}`;
}

/**
 * Получатель из `?kto=` ссылки на конкретный шаг подбора — по такой ссылке
 * квиз начинается со второго вопроса, с уже выбранным адресатом.
 */
export function parseGiftRecipientParam(
  value: string | null,
): GiftRecipient | undefined {
  const parsed = recipientSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

const storedGiftResultSchema = z.object({
  recipient: recipientSchema,
  wish: wishSchema,
  budget: budgetSchema,
});

/** Разбор сохранённого результата из sessionStorage. */
export function parseStoredGiftResult(
  raw: string | null,
): GiftAnswers | undefined {
  if (!raw) return undefined;
  try {
    const parsed = storedGiftResultSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function giftRecipient(id: GiftRecipient) {
  return GIFT_RECIPIENTS.find((item) => item.id === id);
}

export function giftWish(id: GiftWish) {
  return GIFT_WISHES.find((item) => item.id === id);
}

/** Заголовок результата: «Маме — достатка и удачи». */
export function giftPickTitle(answers: GiftAnswers): string {
  const recipient = giftRecipient(answers.recipient)?.short ?? "Близким";
  const wish = giftWish(answers.wish)?.wish ?? "добра";
  return `${recipient} — ${wish}`;
}

/** Состав рекомендованного набора для подписи в результате. */
export function giftSetComposition(slug: string):
  | {
      name: string;
      count: number;
      meaning: string;
      ids: Ornament["id"][];
    }
  | undefined {
  const set = ornamentSets.find((item) => item.slug === slug);
  if (!set) return undefined;
  return {
    name: set.name,
    count: set.ids.length,
    meaning: set.meaning,
    ids: [...set.ids],
  };
}
