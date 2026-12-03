import { expect, test } from "bun:test";
import { CATCH_GAME_DURATION_MS } from "@stariva/web-api/contract";
import {
  CATCH_GAME_BONUS_ORNAMENT_IDS,
  catchGameFallSpeed,
  catchGameMaximums,
  catchGameScore,
  catchGameSpawns,
  plausibleCatchGameResult,
} from "./catch-game";

const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

test("spawn schedule is deterministic for the server-issued seed", () => {
  expect(catchGameSpawns(42)).toEqual(catchGameSpawns(42));
  expect(catchGameSpawns(42)).not.toEqual(catchGameSpawns(43));
});

test("a round is child-friendly but competitive", () => {
  const spawns = catchGameSpawns(42);
  expect(spawns.length).toBeGreaterThanOrEqual(45);
  expect(spawns.length).toBeLessThanOrEqual(65);
  expect(spawns[0]?.atMs).toBeGreaterThanOrEqual(400);
  expect(spawns.at(-1)?.atMs).toBeLessThan(CATCH_GAME_DURATION_MS);
  expect(spawns.filter((spawn) => spawn.golden)).toHaveLength(4);
  for (let seed = 1; seed <= 20; seed += 1) {
    expect(catchGameSpawns(seed).filter((spawn) => spawn.golden)).toHaveLength(
      4,
    );
  }
  for (const spawn of spawns) {
    expect(spawn.xPct).toBeGreaterThanOrEqual(7);
    expect(spawn.xPct).toBeLessThanOrEqual(93);
    expect(spawn.speedPctPerSecond).toBeGreaterThan(20);
    expect(spawn.speedPctPerSecond).toBeLessThan(70);
  }
});

test("round starts slow and speeds up, and every figurine lands in time", () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const spawns = catchGameSpawns(seed);
    const first = spawns.filter(
      (spawn) => spawn.atMs < CATCH_GAME_DURATION_MS / 3,
    );
    const last = spawns.filter(
      (spawn) => spawn.atMs > (CATCH_GAME_DURATION_MS * 2) / 3,
    );
    const firstSpeed = average(first.map((spawn) => spawn.speedPctPerSecond));
    const lastSpeed = average(last.map((spawn) => spawn.speedPctPerSecond));
    expect(lastSpeed).toBeGreaterThan(firstSpeed * 1.5);

    const firstInterval = average(
      first
        .slice(1)
        .map((spawn, index) => spawn.atMs - (first[index]?.atMs ?? 0)),
    );
    const lastInterval = average(
      last
        .slice(1)
        .map((spawn, index) => spawn.atMs - (last[index]?.atMs ?? 0)),
    );
    expect(lastInterval).toBeLessThan(firstInterval);

    // От −11% до пола на 102%: последняя фигурка должна долететь до свистка.
    for (const spawn of spawns) {
      expect(
        spawn.atMs + (113 / spawn.speedPctPerSecond) * 1000,
      ).toBeLessThanOrEqual(CATCH_GAME_DURATION_MS);
    }
  }
});

test("speed model: calm start, fast finish, small figurines outrun large ones", () => {
  const start = catchGameFallSpeed(0, 1);
  const finish = catchGameFallSpeed(1, 1);
  expect(finish / start).toBeGreaterThan(1.8);
  // Первая треть раунда остаётся ближе к спокойному началу, чем к финалу.
  expect(catchGameFallSpeed(1 / 3, 1)).toBeLessThan((start + finish) / 2);
  expect(catchGameFallSpeed(0.5, 0.86)).toBeGreaterThan(
    catchGameFallSpeed(0.5, 1.16),
  );
  expect(catchGameFallSpeed(-1, 1)).toBe(start);
  expect(catchGameFallSpeed(2, 1)).toBe(finish);
});

test("every round hides the same set of bonus figurines", () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const bonuses = catchGameSpawns(seed).filter((spawn) => spawn.bonus);
    expect(bonuses.map((spawn) => spawn.bonus).sort()).toEqual([
      "bell",
      "frost",
      "frost",
      "star",
      "star",
    ]);
    for (const spawn of catchGameSpawns(seed)) {
      if (!spawn.bonus) continue;
      expect(spawn.golden).toBe(false);
      expect(spawn.ornamentId).toBe(CATCH_GAME_BONUS_ORNAMENT_IDS[spawn.bonus]);
    }
  }
});

test("score formula is simple: figurine one point, golden goat three", () => {
  expect(catchGameScore(10, 0)).toBe(10);
  expect(catchGameScore(10, 2)).toBe(14);
});

test("server plausibility rejects impossible scores and accepts honest ones", () => {
  const maximums = catchGameMaximums(42, CATCH_GAME_DURATION_MS);
  expect(maximums.caught).toBe(catchGameSpawns(42).length);
  expect(
    plausibleCatchGameResult(42, {
      score: maximums.score,
      caught: maximums.caught,
      goldenCaught: maximums.goldenCaught,
      missed: 0,
      maxCombo: maximums.caught,
      durationMs: CATCH_GAME_DURATION_MS,
    }),
  ).toBe(true);

  expect(
    plausibleCatchGameResult(42, {
      score: maximums.score + 1,
      caught: maximums.caught,
      goldenCaught: maximums.goldenCaught,
      missed: 0,
      maxCombo: maximums.caught,
      durationMs: CATCH_GAME_DURATION_MS,
    }),
  ).toBe(false);

  expect(
    plausibleCatchGameResult(42, {
      score: 4,
      caught: 4,
      goldenCaught: 1,
      missed: 0,
      maxCombo: 4,
      durationMs: CATCH_GAME_DURATION_MS,
    }),
  ).toBe(false);

  // Особые фигурки входят в потолок: поймать больше, чем упало, нельзя.
  const halfway = catchGameMaximums(42, CATCH_GAME_DURATION_MS / 2);
  expect(
    plausibleCatchGameResult(42, {
      score: halfway.score,
      caught: halfway.caught,
      goldenCaught: halfway.goldenCaught,
      missed: 0,
      maxCombo: halfway.caught,
      durationMs: CATCH_GAME_DURATION_MS / 2,
    }),
  ).toBe(true);
  expect(
    plausibleCatchGameResult(42, {
      score: halfway.score + 1,
      caught: halfway.caught + 1,
      goldenCaught: halfway.goldenCaught,
      missed: 0,
      maxCombo: halfway.caught + 1,
      durationMs: CATCH_GAME_DURATION_MS / 2,
    }),
  ).toBe(false);
});
