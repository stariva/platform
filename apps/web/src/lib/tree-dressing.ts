import { z } from "zod";
import { type Ornament, ornaments } from "./new-year";

/**
 * Игра «Наряди свою ёлку»: посетитель вешает фигурки коллекции на виртуальную
 * ель, собирает смыслы-пожелания и делится нарядом ссылкой. Ссылка кодирует
 * композицию в параметре `?tree=` — по ней страница и OG-открытка рисуют
 * именно ту ёлку, которой поделились.
 */
export const TREE_GAME_PATH = "/naryadi-elku";

/**
 * Точка подвеса: x и y — проценты от прямоугольника кроны (x — от левого края,
 * y — от вершины) на плоской ёлке — SVG-фолбэке и OG-открытке. Ярус нужен сцене,
 * чтобы качать именно ту ветку, на которую села игрушка. Точек больше, чем
 * фигурок: выбор места — часть игры.
 */
export interface TreeSlot {
  x: number;
  y: number;
  tier: number;
  /**
   * Азимут вокруг ствола в градусах: 0 — перед елью, 180 — сзади. Заполнен
   * только у точек боковых и задней сторон; у передних выводится из x.
   */
  turn?: number;
}

/** Точки передней стороны: с них игра начиналась, их знают старые ссылки. */
const FRONT_SLOTS: readonly TreeSlot[] = [
  { x: 50, y: 17, tier: 0 },
  { x: 41, y: 26, tier: 1 },
  { x: 59, y: 26, tier: 1 },
  { x: 33, y: 35, tier: 2 },
  { x: 50, y: 34, tier: 2 },
  { x: 67, y: 35, tier: 2 },
  { x: 26, y: 45, tier: 3 },
  { x: 42, y: 44, tier: 3 },
  { x: 58, y: 44, tier: 3 },
  { x: 74, y: 45, tier: 3 },
  { x: 22, y: 56, tier: 4 },
  { x: 37, y: 55, tier: 4 },
  { x: 53, y: 56, tier: 4 },
  { x: 68, y: 55, tier: 4 },
  { x: 79, y: 56, tier: 4 },
  { x: 17, y: 67, tier: 5 },
  { x: 33, y: 67, tier: 5 },
  { x: 50, y: 67, tier: 5 },
  { x: 67, y: 67, tier: 5 },
  { x: 83, y: 67, tier: 5 },
  { x: 26, y: 78, tier: 5 },
  { x: 44, y: 78, tier: 5 },
  { x: 60, y: 78, tier: 5 },
  { x: 76, y: 78, tier: 5 },
];

/** Сдвиг плоских координат для копий: фигурки разных сторон не ложатся друг на друга. */
const TURNED_SHIFT = [-5, 4, 9] as const;

/** Азимут точки передней стороны: горизонтальный процент → угол от вертикальной оси. */
function frontAzimuth(x: number): number {
  const sinAngle = Math.max(-0.95, Math.min(0.95, ((x - 50) / 50) * 1.08));
  return (Math.asin(sinAngle) * 180) / Math.PI;
}

/** Азимут любой точки вокруг ствола, градусов: 0 — перед елью, 180 — сзади. */
export function slotAzimuth(slot: TreeSlot): number {
  return slot.turn ?? frontAzimuth(slot.x);
}

/**
 * Боковые и задняя стороны — тот же рисунок точек, повёрнутый на 90°, 180° и
 * 270°: ель вращается вокруг ствола, и нарядить можно любую её сторону.
 */
const TURNED_SLOTS: readonly TreeSlot[] = [90, 180, 270].flatMap((turn, copy) =>
  FRONT_SLOTS.map((slot) => ({
    x: Math.min(90, Math.max(10, slot.x + (TURNED_SHIFT[copy] ?? 0))),
    y: slot.y,
    tier: slot.tier,
    turn: frontAzimuth(slot.x) + turn,
  })),
);

export const TREE_SLOTS: readonly TreeSlot[] = [
  ...FRONT_SLOTS,
  ...TURNED_SLOTS,
];

/** Чем ниже на ели, тем крупнее игрушка — простая перспектива кроны. */
export function slotScale(slot: TreeSlot): number {
  return 0.82 + (slot.y / 100) * 0.42;
}

/** Одна повешенная игрушка: образ и точка подвеса. */
export interface TreePlacement {
  id: Ornament["id"];
  slot: number;
}

const ornamentIds = new Set<string>(ornaments.map((item) => item.id));

const treeParamSchema = z
  .string()
  .max(1200)
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(z.string().regex(/^[a-z]+(?:-[a-z]+)*\.\d{1,2}$/))
      .max(TREE_SLOTS.length),
  );

/**
 * Композиция из `?tree=petukh.0,loshadka.5`: мусор, дубликаты образов и
 * занятые дважды точки отбрасываем — ссылку собирает браузер, но её могут
 * править вручную.
 */
export function parseTreeParam(value: string | null): TreePlacement[] {
  const parsed = treeParamSchema.safeParse(value);
  if (!parsed.success) return [];
  const seenIds = new Set<string>();
  const seenSlots = new Set<number>();
  const placements: TreePlacement[] = [];
  for (const entry of parsed.data) {
    const dot = entry.lastIndexOf(".");
    const id = entry.slice(0, dot);
    const slot = Number(entry.slice(dot + 1));
    if (!ornamentIds.has(id)) continue;
    if (!Number.isInteger(slot) || slot < 0 || slot >= TREE_SLOTS.length) {
      continue;
    }
    if (seenIds.has(id) || seenSlots.has(slot)) continue;
    seenIds.add(id);
    seenSlots.add(slot);
    placements.push({ id: id as Ornament["id"], slot });
  }
  return placements;
}

/**
 * Строка для ссылки в порядке подвешивания: от него зависит пожелание
 * `treeWish`, поэтому получатель открытки видит тот же смысл, что и автор.
 */
export function serializeTreeParam(
  placements: readonly TreePlacement[],
): string {
  return placements
    .map((placement) => `${placement.id}.${placement.slot}`)
    .join(",");
}

/** Короткое пожелание образа для тоста и общего смысла ёлки. */
export const ornamentWishes: Record<Ornament["id"], string> = {
  shar: "гармонии и семейного единства",
  matryoshka: "крепкой семьи и бережной заботы",
  loshadka: "удачи в пути и добрых перемен",
  house: "тепла и мира под родной крышей",
  samovar: "душевных разговоров за общим столом",
  window: "уюта и бережного семейного очага",
  balalaika: "радости и лада в доме",
  petukh: "достатка, утреннего света и защиты дома",
  bublik: "изобилия и гостеприимства",
  koza: "весёлого года и лёгкой удачи",
  kozlik: "бодрости и счастливых перемен",
  kokoshnik: "красоты и достоинства",
  snowflake: "чистого листа и зимнего чуда",
  bell: "добрых вестей",
  star: "исполнения заветного желания",
  varezhka: "сердечного тепла и бережных объятий",
  ptitsa: "добрых новостей и лёгких перемен",
  "ded-moroz": "зимнего чуда и исполнения желаний",
  olen: "верного пути и движения к мечте",
  elka: "живой силы и обновления",
  lisichka: "яркой удачи и красивых решений",
  mishka: "семейного тепла и спокойной защиты",
  sova: "мудрости и ясного взгляда",
  zayats: "лёгкости, быстрого счастья и весёлых вестей",
  snegovik: "домашнего веселья и простых зимних радостей",
  belka: "запасливости и домашнего достатка",
};

function joinWishes(wishes: readonly string[]): string {
  const first = wishes[0];
  if (wishes.length === 1 && first) return first;
  return `${wishes.slice(0, -1).join(", ")} и ${wishes[wishes.length - 1] ?? ""}`;
}

/**
 * Общий смысл наряда — связное пожелание на год из коротких формул образов.
 * Берём до трёх первых по очереди подвешивания, остальные честно считаем.
 */
export function treeWish(ids: readonly Ornament["id"][]): string {
  if (ids.length === 0) {
    return "Ветки ждут: выберите фигурки, которые откликаются, и ёлка сложит из них пожелание на год.";
  }
  const key = ids
    .slice(0, 3)
    .map((id) => ornamentWishes[id])
    .filter((wish) => wish !== undefined);
  const rest = ids.length - key.length;
  const tail =
    rest > 0
      ? ` — и ещё ${rest} ${rest === 1 ? "добрый знак" : rest < 5 ? "добрых знака" : "добрых знаков"}`
      : "";
  return `Ваша ёлка желает вам ${joinWishes(key)}${tail}. Хороший год готовится — встретьте его нарядно!`;
}
