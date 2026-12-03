import { expect, test } from "bun:test";
import { CATCH_GAME_DURATION_MS } from "@stariva/web-api/contract";
import {
  catchGameMaximums,
  catchGameScore,
  catchGameSpawns,
  plausibleCatchGameResult,
} from "./catch-game";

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
    expect(spawn.speedPctPerSecond).toBeGreaterThan(30);
    expect(spawn.speedPctPerSecond).toBeLessThan(60);
  }
});

test("score formula is simple: figurine one point, golden goat three", () => {
  expect(catchGameScore(10, 0)).toBe(10);
  expect(catchGameScore(10, 2)).toBe(14);
});

test("server plausibility rejects impossible scores and accepts honest ones", () => {
  const maximums = catchGameMaximums(42, CATCH_GAME_DURATION_MS);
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
});
