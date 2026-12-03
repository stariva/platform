import { CATCH_GAME_DURATION_MS } from "@stariva/web-api/contract";
import type { Ornament } from "./new-year";

export const CATCH_GAME_PATH = "/poimay-obereg";
export const CATCH_GAME_TITLE = "Поймай, они не бьются!";

/** Образы, которые падают в игре: вся красная коллекция и несколько лесных гостей. */
export const CATCH_GAME_ORNAMENT_IDS = [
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
  "kozlik",
  "kokoshnik",
  "snowflake",
  "bell",
  "star",
  "varezhka",
  "ptitsa",
  "olen",
  "elka",
  "mishka",
] as const satisfies readonly Ornament["id"][];

export interface CatchGameSpawn {
  index: number;
  atMs: number;
  xPct: number;
  speedPctPerSecond: number;
  driftPctPerSecond: number;
  ornamentId: Ornament["id"];
  golden: boolean;
  spinDirection: -1 | 1;
  scale: number;
}

/** Детерминированный генератор: один seed даёт одинаковый раунд клиенту и проверке на сервере. */
export function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Раскладка падений раунда. Скорость и темп растут мягко: первые секунды
 * понятны даже дошкольнику, а концовка остаётся азартной для турнира.
 */
export function catchGameSpawns(
  seed: number,
  durationMs = CATCH_GAME_DURATION_MS,
): CatchGameSpawn[] {
  const random = mulberry32(seed);
  const spawns: CatchGameSpawn[] = [];
  let atMs = 450;
  let index = 0;

  // Самая медленная фигурка (34%/с) проходит от −11% до зоны захвата (79%)
  // за ~2,65 с — последняя должна успеть долететь до финиша.
  while (atMs < durationMs - 2_900) {
    const progress = atMs / durationMs;
    const ornamentId =
      CATCH_GAME_ORNAMENT_IDS.at(
        Math.floor(random() * CATCH_GAME_ORNAMENT_IDS.length),
      ) ?? "shar";

    spawns.push({
      index,
      atMs: Math.round(atMs),
      xPct: 7 + random() * 86,
      speedPctPerSecond: 34 + progress * 15 + random() * 7,
      driftPctPerSecond: (random() - 0.5) * (9 + progress * 8),
      ornamentId,
      golden: false,
      spinDirection: random() < 0.5 ? -1 : 1,
      scale: 0.9 + random() * 0.2,
    });

    const interval = 930 - progress * 390 + random() * 110;
    atMs += interval;
    index += 1;
  }

  for (let quarter = 0; quarter < 4; quarter += 1) {
    const start = Math.floor((spawns.length * quarter) / 4);
    const end = Math.floor((spawns.length * (quarter + 1)) / 4);
    const goldenIndex = start + Math.floor(random() * Math.max(1, end - start));
    const spawn = spawns[goldenIndex];
    if (spawn) {
      spawn.golden = true;
      spawn.ornamentId = "koza";
    }
  }

  return spawns;
}

export function catchGameScore(caught: number, goldenCaught: number): number {
  // Обычная фигурка — 1 очко, золотая коза — 3: ещё 2 сверху.
  return caught + goldenCaught * 2;
}

/** Потолок результата к моменту elapsedMs: больше упавших фигурок поймать нельзя. */
export function catchGameMaximums(seed: number, elapsedMs: number) {
  const available = catchGameSpawns(seed).filter(
    (spawn) => spawn.atMs <= elapsedMs,
  );
  const caught = available.length;
  const goldenCaught = available.filter((spawn) => spawn.golden).length;
  return {
    caught,
    goldenCaught,
    score: catchGameScore(caught, goldenCaught),
  };
}

/** Серверная проверка правдоподобия без доверия к клиентскому счёту. */
export function plausibleCatchGameResult(
  seed: number,
  input: {
    score: number;
    caught: number;
    goldenCaught: number;
    missed: number;
    maxCombo: number;
    durationMs: number;
  },
): boolean {
  if (input.score !== catchGameScore(input.caught, input.goldenCaught)) {
    return false;
  }
  if (input.goldenCaught > input.caught) return false;
  if (input.maxCombo > input.caught) return false;

  const maximums = catchGameMaximums(
    seed,
    Math.min(input.durationMs + 500, CATCH_GAME_DURATION_MS),
  );
  return (
    input.caught <= maximums.caught &&
    input.goldenCaught <= maximums.goldenCaught &&
    input.score <= maximums.score
  );
}
