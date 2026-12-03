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

/** Особые фигурки: ловятся как обычные, но на время меняют правила падения. */
export type CatchGameBonus = "frost" | "star" | "bell";

export const CATCH_GAME_BONUS_ORNAMENT_IDS = {
  frost: "snowflake",
  star: "star",
  bell: "bell",
} as const satisfies Record<CatchGameBonus, Ornament["id"]>;

export interface CatchGameSpawn {
  index: number;
  atMs: number;
  xPct: number;
  speedPctPerSecond: number;
  driftPctPerSecond: number;
  ornamentId: Ornament["id"];
  golden: boolean;
  bonus: CatchGameBonus | null;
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

/** Фигурка рождается над сценой и долетает чуть ниже пола, где отскакивает. */
const ENTRY_PCT = -11;
const FLOOR_PCT = 102;
const SCALE_MIN = 0.86;
const SCALE_RANGE = 0.3;

/** В каждом окне раунда раскладка прячет одну особую фигурку. */
const BONUS_WINDOWS = [
  { bonus: "frost", from: 0.14, to: 0.26 },
  { bonus: "star", from: 0.34, to: 0.46 },
  { bonus: "bell", from: 0.5, to: 0.62 },
  { bonus: "frost", from: 0.72, to: 0.82 },
  { bonus: "star", from: 0.84, to: 0.92 },
] as const;

const smoothstep = (value: number) => value * value * (3 - 2 * value);

/**
 * Скорость падения в %/с: от 29 в начале раунда до 56 в конце, а мелкие
 * фигурки обгоняют крупных — в один момент скорости тоже разные.
 */
export function catchGameFallSpeed(progress: number, scale: number): number {
  const ramp = smoothstep(Math.min(1, Math.max(0, progress)));
  return (29 + 27 * ramp) * (1.08 - 0.16 * ((scale - SCALE_MIN) / SCALE_RANGE));
}

/**
 * Раскладка падений раунда. Разгон заметный: первые секунды фигурки падают
 * неспешно и редко, к финалу летят почти вдвое быстрее и чаще.
 */
export function catchGameSpawns(
  seed: number,
  durationMs = CATCH_GAME_DURATION_MS,
): CatchGameSpawn[] {
  const random = mulberry32(seed);
  const spawns: CatchGameSpawn[] = [];
  let atMs = 450;
  let index = 0;

  while (atMs < durationMs) {
    const spawnAt = Math.round(atMs);
    const progress = atMs / durationMs;
    const ramp = smoothstep(Math.min(1, progress));
    const ornamentId =
      CATCH_GAME_ORNAMENT_IDS.at(
        Math.floor(random() * CATCH_GAME_ORNAMENT_IDS.length),
      ) ?? "shar";
    const scale = SCALE_MIN + random() * SCALE_RANGE;
    const speedPctPerSecond =
      catchGameFallSpeed(progress, scale) * (0.96 + random() * 0.08);

    // Последняя фигурка должна успеть долететь до пола до финального свистка.
    if (
      spawnAt + ((FLOOR_PCT - ENTRY_PCT) / speedPctPerSecond) * 1000 >
      durationMs
    ) {
      break;
    }

    spawns.push({
      index,
      atMs: spawnAt,
      xPct: 7 + random() * 86,
      speedPctPerSecond,
      driftPctPerSecond: (random() - 0.5) * (9 + ramp * 8),
      ornamentId,
      golden: false,
      bonus: null,
      spinDirection: random() < 0.5 ? -1 : 1,
      scale,
    });

    atMs += 980 - 470 * ramp + random() * 110;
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

  for (const window of BONUS_WINDOWS) {
    const candidates = spawns.filter((spawn) => {
      if (spawn.golden || spawn.bonus) return false;
      const progress = spawn.atMs / durationMs;
      return progress >= window.from && progress < window.to;
    });
    const spawn = candidates[Math.floor(random() * candidates.length)];
    if (spawn) {
      spawn.bonus = window.bonus;
      spawn.ornamentId = CATCH_GAME_BONUS_ORNAMENT_IDS[window.bonus];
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
