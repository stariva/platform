import { productSlugSchema } from "@stariva/validators";
import { z } from "zod";
import type { Product } from "./catalog/types";
import { madeToOrderLeadTime } from "./made-to-order";

/** Merchandising only: prices, photos and descriptions always come from products.
 * Publish figurines as interior / ornaments, sets as interior / ornament_sets
 * and printable packaging as interior / gift_boxes; madeToOrder=true.
 * They are produced after payment, so neither stock nor Ozon Seller SKUs are
 * needed: delivery is calculated and shipped through Ozon Delivery for Business.
 * The base set is without the printable box: packaging is a separate
 * gift_boxes product, so the buyer can choose either variant.
 */
export const NEW_YEAR_PATH = "/novogodnie-ukrasheniya";
export const NEW_YEAR_BUSINESS_PATH = `${NEW_YEAR_PATH}/dlya-biznesa`;
export const NEW_YEAR_IMAGE = "/images/new-year/hero-russkaya-skazka-v2.webp";
export const NEW_YEAR_CARD_IMAGE =
  "/images/new-year/category-russkaya-skazka.webp";
export const NEW_YEAR_MATERIAL_COPY =
  "Не бьются, как стекло, и не разлетаются на острые осколки. Тонкая рельефная фактура 3D-печати напоминает резную кость и вышивку крестиком.";

/**
 * Посылка любой конфигурации новогоднего набора — по ней Ozon считает доставку
 * до оплаты. Выбранная покупателем коробка не меняет внешний отправочный размер:
 * все составы помещаются в одинаковый транспортный короб.
 */
export const NEW_YEAR_PARCEL = {
  weightGrams: 700,
  lengthCm: 30,
  widthCm: 20,
  heightCm: 10,
} as const;

/**
 * Срок изготовления сезонных изделий после оплаты. Печать партиями быстрее
 * плетения макраме, поэтому общий MADE_TO_ORDER_DAYS сюда не подходит: срок
 * уходит в заказ и письма покупателю, а витринный по строке товара —
 * в lead_time_min/max_days (1 и 2) и текстах лендингов.
 */
export const NEW_YEAR_LEAD_TIME_DAYS = { min: 1, max: 2 } as const;
export const NEW_YEAR_LEAD_TIME = madeToOrderLeadTime({
  leadTimeDays: NEW_YEAR_LEAD_TIME_DAYS,
});

/** Срок на витрине: указанный для товара или общий для новогодней коллекции. */
export function newYearProductLeadTime(
  product: Pick<Product, "leadTimeDays">,
): string {
  return product.leadTimeDays
    ? madeToOrderLeadTime(product)
    : NEW_YEAR_LEAD_TIME;
}

/** Отдельные фигурки печатаются партиями: меньше этого количества заказ не принимаем. */
export const MIN_NEW_YEAR_ORNAMENT_QUANTITY = 7;

/** Большая горизонтальная подвеска с цифрами года — самостоятельный сувенир, а не часть поштучного минимального набора. */
export const YEAR_OBEREG_2027_SLUG = "novogodnee-ukrashenie-2027";
export const YEAR_OBEREG_2027_IMAGE = "/images/new-year/2027.png";
export const YEAR_OBEREG_2027_DISPLAY_NAME = "Оберег 2027";
export const YEAR_OBEREG_2027_HREF = `/catalog/interior/${YEAR_OBEREG_2027_SLUG}`;
export const MAX_YEAR_OBEREG_2027_QUANTITY = 3;

export function isYearObereg2027Slug(slug: string): boolean {
  return slug === YEAR_OBEREG_2027_SLUG;
}

/** Ячеек в стандартном подарочном футляре: большему составу нужен большой футляр. */
export const NEW_YEAR_GIFT_BOX_CAPACITY = 7;

/** Мерчандайзинг подарочных футляров: вместимость и подача в конфигураторе. */
export const newYearGiftBoxes = [
  {
    slug: "novogodnyaya-podarochnaya-korobka",
    capacity: 7,
    title: "Подарочный футляр-шкатулка",
    text: "Выдвижной ящик с молочным орнаментом и 7 ячейками",
  },
  {
    slug: "novogodnyaya-podarochnaya-korobka-na-14",
    capacity: 14,
    title: "Большой футляр на 14 фигурок",
    text: "Выдвижной ящик с 14 ячейками — для «Зимнего леса», «Сказочного терема» и больших наборов, собранных поштучно",
  },
] as const;

/** Вместимость футляра по slug'у товара; неизвестные коробки считаем стандартными. */
export function newYearGiftBoxCapacity(slug: string): number {
  return (
    newYearGiftBoxes.find((box) => box.slug === slug)?.capacity ??
    NEW_YEAR_GIFT_BOX_CAPACITY
  );
}

/** Подарочный футляр из новогоднего конфигуратора. */
export function isNewYearGiftBoxSlug(slug: string): boolean {
  return newYearGiftBoxes.some((box) => box.slug === slug);
}

/** Подача футляра в конфигураторе; у неизвестных коробок — нейтральный текст. */
export function newYearGiftBoxMerchandising(slug: string): {
  title: string;
  text: string;
} {
  const known = newYearGiftBoxes.find((box) => box.slug === slug);
  if (known) return { title: known.title, text: known.text };
  return {
    title: "Подарочный футляр-шкатулка",
    text: `Выдвижной ящик с молочным орнаментом и ${NEW_YEAR_GIFT_BOX_CAPACITY} ячейками`,
  };
}

function pluralSlavic(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function pluralFigurines(count: number): string {
  return pluralSlavic(count, "фигурка", "фигурки", "фигурок");
}

export function pluralOrnaments(count: number): string {
  return pluralSlavic(count, "образ", "образа", "образов");
}

export function accusativeFigurines(count: number): string {
  const form = pluralFigurines(count);
  return form === "фигурка" ? "фигурку" : form;
}

export function pluralGiftBoxes(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "футляр";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return "футляра";
  }
  return "футляров";
}

export function pluralCells(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "ячейка";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return "ячейки";
  }
  return "ячеек";
}

export const ornaments = [
  {
    id: "shar",
    name: "Ёлочный шар",
    meaning: "Символ гармонии и семейного единства.",
    detail:
      "Круглый подвес с крупным цветком, веточками и растительным узором.",
  },
  {
    id: "matryoshka",
    name: "Матрёшка",
    meaning: "Символ материнской заботы и крепкой семьи.",
    detail:
      "Расписная матрёшка в цветочном платке — самый узнаваемый народный образ.",
  },
  {
    id: "loshadka",
    name: "Лошадка",
    meaning: "Символ доброго пути, бодрости и удачи.",
    detail:
      "Узорная лошадка с цветочной сбруей по мотивам русской деревянной игрушки.",
  },
  {
    id: "house",
    name: "Домик",
    meaning: "Пожелание мира, тепла и благополучия под родной крышей.",
    detail: "Уютный домик с резными ставнями и тёплым светом в окнах.",
  },
  {
    id: "samovar",
    name: "Самовар",
    meaning: "Символ хлебосольного дома, душевных бесед и семейного чаепития.",
    detail: "Нарядный самовар с цветочной розеткой и ажурными ручками.",
  },
  {
    id: "window",
    name: "Резной наличник",
    meaning: "Хранитель семейного очага и уюта.",
    detail: "Распахнутые ставни и узоры, вдохновлённые деревянным зодчеством.",
  },
  {
    id: "balalaika",
    name: "Балалайка",
    meaning: "Символ радости, душевного праздника и лада в доме.",
    detail: "Узорный корпус, тонкий гриф и тёплый музыкальный образ.",
  },
  {
    id: "petukh",
    name: "Петух",
    meaning: "Символ достатка и защиты дома от невзгод.",
    detail: "Нарядный петух с цветком на крыле и пышным узорным хвостом.",
  },
  {
    id: "bublik",
    name: "Баранка",
    meaning: "Символ круга жизни, изобилия и гостеприимства.",
    detail: "Круглый подвес с ажурной серединой и растительным узором.",
  },
  {
    id: "koza",
    name: "Коза",
    meaning: "Знак весёлого, щедрого года и лёгкой удачи.",
    detail: "Нарядная коза с цветком на роге и праздничным святочным узором.",
  },
  {
    id: "kozlik",
    name: "Козлик",
    meaning: "Добрый знак бодрости, задора и счастливых перемен.",
    detail: "Шаловливый козлик с цветочным узором и тонкими рожками.",
  },
  {
    id: "kokoshnik",
    name: "Кокошник",
    meaning: "Символ женской красоты, достоинства и заботы о доме.",
    detail: "Нарядный кокошник с цветочным венцом и ажурным узором.",
  },
  {
    id: "snowflake",
    name: "Снежинка",
    meaning: "Знак чистого листа, обновления и зимнего чуда.",
    detail: "Ажурная снежинка с цветочной розеткой и народным орнаментом.",
  },
  {
    id: "bell",
    name: "Колокольчик",
    meaning: "Знак добрых вестей и светлой радости в доме.",
    detail: "Нарядный колокольчик с бантом, цветочной розеткой и бусинами.",
  },
  {
    id: "star",
    name: "Звезда",
    meaning: "Путеводный знак, оберегающий заветное желание.",
    detail: "Пятиконечная звезда с резным цветком и молочным контуром.",
  },
  {
    id: "varezhka",
    name: "Варежка",
    meaning: "Пожелание заботы, сердечного тепла и бережных объятий.",
    detail: "Тёплая варежка с цветком, завитками и уютным зимним узором.",
  },
  {
    id: "ptitsa",
    name: "Птица",
    meaning: "Вестница добрых новостей и лёгких перемен.",
    detail: "Узорная птица с распахнутым крылом и белым растительным рельефом.",
  },
  {
    id: "ded-moroz",
    name: "Дед Мороз",
    meaning: "Хранитель зимнего чуда, подарков и исполнения желаний.",
    detail: "Добрый Дед Мороз с резным белым узором на синем зимнем силуэте.",
  },
  {
    id: "olen",
    name: "Олень",
    meaning: "Знак верного пути, благородной силы и движения к мечте.",
    detail: "Гордый олень с ветвистыми рогами и цветочным белым рельефом.",
  },
  {
    id: "elka",
    name: "Ёлка",
    meaning: "Символ живой силы, обновления и нескучного дома.",
    detail: "Нарядная ёлка со славянским растительным орнаментом.",
  },
  {
    id: "lisichka",
    name: "Лисичка",
    meaning: "Знак яркой удачи, смекалки и красивых решений.",
    detail: "Лесная лисичка с пышным хвостом и белым цветочным узором.",
  },
  {
    id: "mishka",
    name: "Мишка",
    meaning: "Оберег семейного тепла, силы и спокойной защиты.",
    detail: "Уютный мишка с резным орнаментом, как тёплый зимний талисман.",
  },
  {
    id: "sova",
    name: "Сова",
    meaning: "Символ мудрости, ясного взгляда и бережного выбора.",
    detail: "Сова с ажурными крыльями, лесными веточками и белым рельефом.",
  },
  {
    id: "zayats",
    name: "Заяц",
    meaning: "Добрый знак лёгкости, быстрого счастья и весёлых вестей.",
    detail: "Прыткий заяц с цветочным орнаментом и мягким зимним характером.",
  },
  {
    id: "snegovik",
    name: "Снеговик",
    meaning: "Символ домашнего веселья и простых зимних радостей.",
    detail:
      "Снеговик с нарядным рельефом — самый жизнерадостный гость коллекции.",
  },
  {
    id: "belka",
    name: "Белка",
    meaning: "Знак запасливости, домашнего достатка и ловкой удачи.",
    detail: "Белка с жёлудем, пушистым хвостом и белым лесным орнаментом.",
  },
] as const;

export type Ornament = (typeof ornaments)[number];
export const ornamentSlug = (id: Ornament["id"]) =>
  `novogodnee-ukrashenie-${id}`;

/** Локальный эскиз фигурки до загрузки фотографии товара в админке. */
export const ornamentImage = (id: Ornament["id"]) =>
  `/images/new-year/${id}.png`;

// «Сказочный терем» первый: у него наибольшая выгода, и конфигуратор
// подаёт его как главный набор коллекции.
export const ornamentSets = [
  {
    slug: "novogodniy-nabor-skazochniy-terem",
    name: "Сказочный терем",
    meaning:
      "Полное собрание добрых пожеланий семье — 14 оберегов в одном наборе.",
    description:
      "Обе семёрки в одном тереме — 14 образов со смыслом: петух — символ достатка и защиты дома от невзгод, резной наличник — хранитель семейного очага и уюта, баранка — символ круга жизни, изобилия и гостеприимства, коза — знак весёлого, щедрого года и лёгкой удачи.",
    ids: [
      "shar",
      "matryoshka",
      "loshadka",
      "house",
      "samovar",
      "window",
      "balalaika",
      "petukh",
      "bublik",
      "koza",
      "snowflake",
      "bell",
      "kokoshnik",
      "varezhka",
    ],
  },
  {
    slug: "novogodniy-nabor-zimniy-les",
    name: "Зимний лес",
    meaning: "Зимнее чудо, семейное тепло и лёгкая удача — 10 лесных оберегов.",
    description:
      "Десять синих фигурок с белым рельефом — Дед Мороз, олень, нарядная ёлка и лесные звери. Собрание для зимней сказки дома или готового подарка близким.",
    ids: [
      "ptitsa",
      "ded-moroz",
      "olen",
      "elka",
      "lisichka",
      "mishka",
      "sova",
      "zayats",
      "snegovik",
      "belka",
    ],
  },
  {
    slug: "novogodniy-nabor-russkaya-skazka",
    name: "Русская сказка",
    meaning: "Пожелание достатка, защиты семейного очага и лёгкой удачи.",
    description:
      "Семь образов народной сказки со смыслом: петух — символ достатка и защиты дома от невзгод, резной наличник — хранитель семейного очага и уюта, коза — знак весёлого, щедрого года и лёгкой удачи, балалайка, лошадка, матрёшка и шар — к радости и крепкой семье.",
    ids: [
      "shar",
      "matryoshka",
      "petukh",
      "loshadka",
      "balalaika",
      "window",
      "koza",
    ],
  },
  {
    slug: "novogodniy-nabor-zimniy-uyut",
    name: "Зимний уют",
    meaning: "Пожелание домашнего тепла, заботы и хлебосольного достатка.",
    description:
      "Семь тёплых образов-оберегов для дома: баранка — символ круга жизни, изобилия и гостеприимства, самовар — к душевным встречам, домик и варежка — к уюту и заботе, кокошник, колокольчик и снежинка — к ладу и добрым вестям.",
    ids: [
      "snowflake",
      "varezhka",
      "bell",
      "kokoshnik",
      "house",
      "samovar",
      "bublik",
    ],
  },
] satisfies {
  slug: string;
  name: string;
  meaning: string;
  description: string;
  ids: Ornament["id"][];
}[];

const SET_FALLBACK_IMAGES: ReadonlyMap<string, string> = new Map([
  ["novogodniy-nabor-zimniy-les", "/images/new-year/winter-forest-set.png"],
]);

export function isNewYearProduct(slug: string): boolean {
  return (
    ornaments.some((item) => ornamentSlug(item.id) === slug) ||
    ornamentSets.some((set) => set.slug === slug)
  );
}

export const NEW_YEAR_SUBCATEGORIES = [
  "ornaments",
  "ornament_sets",
  "gift_boxes",
] as const;

export type NewYearSubcategory = (typeof NEW_YEAR_SUBCATEGORIES)[number];

export function isNewYearSubcategory(
  subcategory: string,
): subcategory is NewYearSubcategory {
  return (NEW_YEAR_SUBCATEGORIES as readonly string[]).includes(subcategory);
}

/** Slug фигурки из `?ornament=` ссылки «Собрать набор»; мусор отбрасываем. */
export function parseOrnamentParam(value: string | null): string | undefined {
  const parsed = productSlugSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

const ornamentsParamSchema = z
  .string()
  .max(2000)
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(productSlugSchema).max(32));

/** Список slug'ов из `?ornaments=` (персональная подборка); мусор отбрасываем. */
export function parseOrnamentsParam(value: string | null): string[] {
  const parsed = ornamentsParamSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** Компактная карточка товара для интерактивного конфигуратора. */
export interface NewYearConfiguratorProduct {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  price: number;
  currency: string;
  images: string[];
  category: Product["category"];
  subcategory: Product["subcategory"];
  ozonSku?: number;
  inStock: boolean;
  stockAvailable: number;
  madeToOrder: boolean;
  dimensions?: string;
  color?: string;
}

export function toNewYearConfiguratorProduct(
  product: Product,
): NewYearConfiguratorProduct {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    shortDescription: product.shortDescription,
    price: product.price,
    currency: product.currency,
    images: product.images,
    category: product.category,
    subcategory: product.subcategory,
    ozonSku: product.ozonSku,
    inStock: product.inStock,
    stockAvailable: product.stockAvailable,
    madeToOrder: product.madeToOrder,
    dimensions: product.dimensions,
    color: product.color,
  };
}

export interface NewYearSetCompositionItem<TProduct> {
  id: Ornament["id"];
  name: string;
  meaning: string;
  slug: string;
  product?: TProduct;
}

export interface NewYearSetMerchandising<TProduct> {
  definition?: (typeof ornamentSets)[number];
  items: NewYearSetCompositionItem<TProduct>[];
  separateTotal?: number;
  savings?: number;
}

/**
 * Мерчандайзинговые данные готового набора: статический состав коллекции
 * плюс актуальные цены отдельных фигурок из каталога. Если хотя бы одной
 * фигурки нет в каталоге, честное сравнение цен не показываем.
 */
export function newYearSetMerchandising<
  TSet extends { slug: string; price: number; currency: string },
  TOrnament extends { slug: string; price: number; currency: string },
>(
  setProduct: TSet,
  ornamentProducts: TOrnament[],
): NewYearSetMerchandising<TOrnament> {
  const definition = ornamentSets.find((set) => set.slug === setProduct.slug);
  if (!definition) return { items: [] };

  const items = definition.ids.map((id) => {
    const slug = ornamentSlug(id);
    const ornament = ornaments.find((item) => item.id === id);
    return {
      id,
      name: ornament?.name ?? id,
      meaning: ornament?.meaning ?? "",
      slug,
      product: ornamentProducts.find((product) => product.slug === slug),
    };
  });
  const canCompare =
    items.length > 0 &&
    items.every(
      (item) =>
        item.product &&
        item.product.price > 0 &&
        item.product.currency === setProduct.currency,
    );
  const separateTotal = canCompare
    ? items.reduce((sum, item) => sum + (item.product?.price ?? 0), 0)
    : undefined;
  const savings =
    separateTotal !== undefined && separateTotal > setProduct.price
      ? separateTotal - setProduct.price
      : undefined;

  return { definition, items, separateTotal, savings };
}

/** id статического эскиза по slug'у товара; нужен только как визуальный fallback. */
export function ornamentIdForSlug(slug: string): Ornament["id"] | undefined {
  const prefix = "novogodnee-ukrashenie-";
  if (!slug.startsWith(prefix)) return undefined;
  const id = slug.slice(prefix.length);
  return ornaments.some((item) => item.id === id)
    ? (id as Ornament["id"])
    : undefined;
}

export function ornamentMeaningForSlug(slug: string): string | undefined {
  const id = ornamentIdForSlug(slug);
  return id ? ornaments.find((item) => item.id === id)?.meaning : undefined;
}

export function ornamentDetailForSlug(slug: string): string | undefined {
  const id = ornamentIdForSlug(slug);
  return id ? ornaments.find((item) => item.id === id)?.detail : undefined;
}

const REDUNDANT_TITLE_PREFIX =
  /^(?:Новогоднее украшение|Новогодний набор)\s+«(.+)»$/i;

/** Короткое чистое имя фигурки или набора для карточек новогоднего лендинга. */
export function newYearDisplayName(
  product: Pick<NewYearConfiguratorProduct, "name" | "slug">,
): string {
  if (isYearObereg2027Slug(product.slug)) return YEAR_OBEREG_2027_DISPLAY_NAME;
  const ornamentId = ornamentIdForSlug(product.slug);
  if (ornamentId) {
    const known = ornaments.find((item) => item.id === ornamentId);
    if (known) return known.name;
  }
  const set = ornamentSets.find((item) => item.slug === product.slug);
  if (set) return `Набор «${set.name}»`;
  const match = product.name.trim().match(REDUNDANT_TITLE_PREFIX);
  return match?.[1] ?? product.name;
}

/** Можно ли заказать сезонное изделие с изготовлением после оплаты. */
export function isNewYearProductPurchasable(
  product:
    | Pick<NewYearConfiguratorProduct, "madeToOrder" | "currency" | "price">
    | undefined,
): boolean {
  return Boolean(
    product?.madeToOrder && product.currency === "RUB" && product.price > 0,
  );
}

export interface NewYearSharedOrnamentSpecs {
  dimensions?: string;
  color?: string;
}

function sharedAttribute<TProduct>(
  products: readonly TProduct[],
  pick: (product: TProduct) => string | undefined,
): string | undefined {
  const values = products
    .map((product) => pick(product)?.trim())
    .filter((value): value is string => Boolean(value));
  if (values.length === 0) return undefined;
  const first = values[0];
  return values.every((value) => value === first) ? first : undefined;
}

/** Общие характеристики фигурок коллекции, чтобы не дублировать их в каждой карточке. */
export function sharedNewYearOrnamentSpecs(
  products: readonly Pick<NewYearConfiguratorProduct, "dimensions" | "color">[],
): NewYearSharedOrnamentSpecs {
  return {
    dimensions: sharedAttribute(products, (product) => product.dimensions),
    color: sharedAttribute(products, (product) => product.color),
  };
}

/** Состав готового набора в заказе: имена и количество фигурок в порядке коллекции. */
export function newYearSetContents(
  slug: string,
): { name: string; quantity: number }[] {
  const definition = ornamentSets.find((set) => set.slug === slug);
  if (!definition) return [];
  const quantities = new Map<Ornament["id"], number>();
  for (const id of definition.ids) {
    quantities.set(id, (quantities.get(id) ?? 0) + 1);
  }
  return definition.ids.flatMap((id) => {
    const quantity = quantities.get(id);
    if (quantity === undefined) return [];
    quantities.delete(id);
    return [
      {
        name: ornaments.find((item) => item.id === id)?.name ?? id,
        quantity,
      },
    ];
  });
}

/** Сколько маленьких фигурок в одной единице товара. Большой оберег года не участвует в поштучном минимуме — он самостоятельный сувенир. */
export function newYearFigurinesPerItem(
  slug: string,
  subcategory?: NewYearSubcategory,
): number {
  if (isYearObereg2027Slug(slug)) return 0;
  if (subcategory === "ornaments" || ornamentIdForSlug(slug)) return 1;
  return ornamentSets.find((set) => set.slug === slug)?.ids.length ?? 0;
}

export interface NewYearMinimumOrderItem {
  productSlug: string;
  quantity: number;
  /** Сохранённый в корзине или вычисленный сервером состав позиции. */
  newYearFigurines?: number;
}

/**
 * Сколько фигурок не хватает до производственной партии. Большой оберег года
 * можно купить один, но он не «закрывает» минимум маленьких фигурок: если
 * покупатель добавил 1–6 маленьких, партию всё равно нужно добрать до семи.
 */
export function newYearMinimumOrderMissing(
  items: readonly NewYearMinimumOrderItem[],
): number {
  let batchFigurines = 0;
  let hasObereg = false;
  let hasOtherItems = false;
  for (const item of items) {
    if (item.quantity <= 0) continue;
    if (isYearObereg2027Slug(item.productSlug)) {
      hasObereg = true;
      continue;
    }
    hasOtherItems = true;
    batchFigurines +=
      item.quantity *
      (item.newYearFigurines ?? newYearFigurinesPerItem(item.productSlug));
  }
  // Отдельно продаётся только сам оберег: футляр без маленьких фигурок не продаём.
  if (hasObereg && !hasOtherItems) return 0;
  return Math.max(0, MIN_NEW_YEAR_ORNAMENT_QUANTITY - batchFigurines);
}

/** Фото товара из базы; локальный эскиз — только если фото ещё не загружено. */
export function newYearProductImage(
  product: Pick<NewYearConfiguratorProduct, "images" | "slug">,
): string {
  const image = product.images[0];
  if (image && !image.endsWith("/placeholder.jpg")) return image;
  if (isYearObereg2027Slug(product.slug)) return YEAR_OBEREG_2027_IMAGE;
  const ornamentId = ornamentIdForSlug(product.slug);
  if (ornamentId) return ornamentImage(ornamentId);
  return SET_FALLBACK_IMAGES.get(product.slug) ?? "/placeholder.jpg";
}

const LEGACY_BOX_SLUGS = ["novogodnyaya-podarochnaya-korobka"];

export function newYearSubcategoryFor(
  product: Pick<Product, "slug" | "subcategory">,
): NewYearSubcategory | undefined {
  if (isNewYearSubcategory(product.subcategory)) return product.subcategory;
  if (product.subcategory !== "planters") return undefined;
  if (
    isYearObereg2027Slug(product.slug) ||
    ornaments.some((item) => ornamentSlug(item.id) === product.slug)
  ) {
    return "ornaments";
  }
  if (ornamentSets.some((set) => set.slug === product.slug)) {
    return "ornament_sets";
  }
  if (LEGACY_BOX_SLUGS.includes(product.slug)) return "gift_boxes";
}

/**
 * Готовые наборы в порядке коллекции: «Сказочный терем» первым, затем
 * «Зимний лес» и семёрки. Наборы вне статической коллекции — в конце,
 * в исходном порядке.
 */
export function sortNewYearSets<TSet extends { slug: string }>(
  sets: readonly TSet[],
): TSet[] {
  const rank = (slug: string) => {
    const index = ornamentSets.findIndex((set) => set.slug === slug);
    return index === -1 ? ornamentSets.length : index;
  };
  return [...sets].sort((a, b) => rank(a.slug) - rank(b.slug));
}

/** В составе набора есть коза — символ 2027 года. */
export function newYearSetHasKoza(slug: string): boolean {
  const ids: readonly string[] | undefined = ornamentSets.find(
    (set) => set.slug === slug,
  )?.ids;
  return ids?.includes("koza") ?? false;
}

export interface NewYearProductGroups {
  ornaments: Product[];
  sets: Product[];
  boxes: Product[];
}

/**
 * Товары сезонного раздела из каталога. Основной признак — подкатегория,
 * а совпадение старых slug'ов с planters оставлено для переходного периода.
 */
export function groupNewYearProducts(
  products: Product[],
): NewYearProductGroups {
  const groups: NewYearProductGroups = { ornaments: [], sets: [], boxes: [] };
  for (const product of products) {
    switch (newYearSubcategoryFor(product)) {
      case "ornaments":
        groups.ornaments.push(product);
        break;
      case "ornament_sets":
        groups.sets.push(product);
        break;
      case "gift_boxes":
        groups.boxes.push(product);
        break;
    }
  }
  return groups;
}
