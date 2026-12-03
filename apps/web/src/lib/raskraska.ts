import { type Ornament, ornaments } from "./new-year";

/**
 * Игра «Раскраска "Русская сказка"»: онлайн-раскраска фигурок коллекции
 * и PDF-пак контуров для печати за подписку. Контуры — те же векторные
 * профили, по которым фигурки печатаются в мастерской: у части коллекции
 * («русская сказка») фирменная расцветка красно-молочная, у «зимнего леса» —
 * сине-белая. Онлайн-режим красит заливку зон, пресет возвращает фирменный
 * узор одним нажатием.
 */

export const RASKRASKA_PATH = "/raskraska";

/** Фирменные цвета коллекции — совпадают с исходными заливками контуров. */
export const BRAND_RED = "#bd241d";
export const BRAND_MILK = "#fff0d5";
export const BRAND_BLUE = "#0b4e9d";

export type RaskraskaSeries = "skazka" | "les";

export interface RaskraskaFigure {
  /** Совпадает с id фигурки каталога — по нему находим товар и смысл образа. */
  id: Ornament["id"];
  /** Контур в public: векторный профиль, по которому печатают фигурку. */
  svg: string;
  /** Серия влияет только на подачу: «сказка» — красно-молочная, «лес» — сине-белая. */
  series: RaskraskaSeries;
}

function figure(
  id: Ornament["id"],
  svg: string,
  series: RaskraskaSeries,
): RaskraskaFigure {
  return { id, svg, series };
}

const ny = (id: string) => `/images/new-year/${id}.svg`;
const wf = (id: string) => `/winter_forest/${id}.svg`;

/**
 * Все фигурки коллекции с векторными контурами: 16 образов народной сказки
 * и 10 — зимнего леса. Порядок повторяет каталог, чтобы ребёнок мог найти
 * фигурку со своей живой ёлки.
 */
export const raskraskaFigures = [
  figure("shar", ny("shar"), "skazka"),
  figure("matryoshka", ny("matryoshka"), "skazka"),
  figure("loshadka", ny("loshadka"), "skazka"),
  figure("house", ny("house"), "skazka"),
  figure("samovar", ny("samovar"), "skazka"),
  figure("window", ny("window"), "skazka"),
  figure("balalaika", ny("balalaika"), "skazka"),
  figure("petukh", ny("petukh"), "skazka"),
  figure("bublik", ny("bublik"), "skazka"),
  figure("koza", ny("koza"), "skazka"),
  figure("kozlik", ny("kozlik"), "skazka"),
  figure("kokoshnik", ny("kokoshnik"), "skazka"),
  figure("snowflake", ny("snowflake"), "skazka"),
  figure("bell", ny("bell"), "skazka"),
  figure("star", ny("star"), "skazka"),
  figure("varezhka", ny("varezhka"), "skazka"),
  figure("ptitsa", wf("bird_qidi_plus5"), "les"),
  figure("ded-moroz", wf("ded_moroz_qidi_plus5"), "les"),
  figure("olen", wf("deer_ornament_qidi_plus5"), "les"),
  figure("elka", wf("elka_qidi"), "les"),
  figure("lisichka", wf("fox_qidi_plus5"), "les"),
  figure("mishka", wf("mishka_qidi_plus5"), "les"),
  figure("sova", wf("owl_qidi_plus5"), "les"),
  figure("zayats", wf("rabbit_qidi_plus5"), "les"),
  figure("snegovik", wf("snowman_qidi_plus5"), "les"),
  figure("belka", wf("squirrel_qidi_plus5"), "les"),
] as const satisfies readonly RaskraskaFigure[];

export type RaskraskaFigureId = (typeof raskraskaFigures)[number]["id"];
export const RASKRASKA_FIGURE_COUNT = raskraskaFigures.length;

export function raskraskaFigure(id: string): RaskraskaFigure | undefined {
  return raskraskaFigures.find((item) => item.id === id);
}

/** Смысл и имя образа — из общего каталога коллекции, не дублируем тексты. */
export function raskraskaOrnament(id: RaskraskaFigureId): Ornament {
  const ornament = ornaments.find((item) => item.id === id);
  if (!ornament) throw new Error(`unknown raskraska figure: ${id}`);
  return ornament;
}

/**
 * Палитра онлайн-раскраски. Первыми — фирменные красный и молочный,
 * чтобы «свой» узор всегда собирался рядом с фирменным. Белый — ластик:
 * возвращает зоне бумагу.
 */
export const raskraskaPalette = [
  { color: BRAND_RED, name: "Красный" },
  { color: BRAND_MILK, name: "Молочный" },
  { color: "#7f2d26", name: "Терем" },
  { color: BRAND_BLUE, name: "Синий" },
  { color: "#7fb3e0", name: "Голубой" },
  { color: "#3e7c4f", name: "Еловый" },
  { color: "#f2b718", name: "Медовый" },
  { color: "#e06b2d", name: "Охра" },
  { color: "#e89bb0", name: "Розовый" },
  { color: "#6b4a2f", name: "Ореховый" },
  { color: "#2c241b", name: "Угольный" },
  { color: "#ffffff", name: "Ластик" },
] as const;

/** Цвет бумаги в онлайн-раскраске и заливка нераскрашенных зон. */
export const RASKRASKA_PAPER = "#ffffff";
