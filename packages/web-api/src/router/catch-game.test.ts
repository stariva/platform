import { expect, test } from "bun:test";
import type { CatchGamePlayer } from "../contract";
import type { CatchGameServices } from "../orpc";

const { safe } = await import("@orpc/client");
const {
  CatchGameNicknameTakenError,
  CatchGamePlayerNotFoundError,
  CatchGameRoundInvalidError,
  CatchGameUnavailableError,
} = await import("../contract");
const { lastStatus, wireClient } = await import("../testing/wire-client");

const player: CatchGamePlayer = {
  playerId: "player-1",
  nickname: "Маша",
  bestScore: 12,
  bestCaught: 10,
  bestCombo: 5,
  roundsPlayed: 2,
};

const leaderboard = {
  entries: [
    {
      rank: 1,
      playerId: player.playerId,
      nickname: player.nickname,
      score: player.bestScore,
      caught: player.bestCaught,
      combo: player.bestCombo,
      roundsPlayed: player.roundsPlayed,
    },
  ],
  totalPlayers: 1,
};

function catchGameServices(
  overrides: Partial<CatchGameServices> = {},
): CatchGameServices {
  return {
    leaderboard: async () => leaderboard,
    register: async () => ({
      playerToken: "a".repeat(48),
      player,
      leaderboard,
    }),
    me: async () => ({ player, leaderboard }),
    startRound: async () => ({
      roundId: "round-1",
      seed: 42,
      durationMs: 45_000,
      startedAt: new Date(0).toISOString(),
      expiresAt: new Date(45_000).toISOString(),
    }),
    finishRound: async () => ({
      player,
      rank: 1,
      newBest: true,
      leaderboard,
    }),
    ...overrides,
  };
}

test("leaderboard is public and passes the requested limit", async () => {
  const seen: number[] = [];
  const client = wireClient({
    services: {
      catchGame: catchGameServices({
        leaderboard: async ({ limit }) => {
          seen.push(limit);
          return leaderboard;
        },
      }),
    },
  });
  expect(await client.catchGame.leaderboard({ limit: 5 })).toEqual(leaderboard);
  expect(seen).toEqual([5]);
});

test("register returns the browser token and player", async () => {
  const client = wireClient({ services: { catchGame: catchGameServices() } });
  const result = await client.catchGame.register({ nickname: "Маша" });
  expect(result.player).toEqual(player);
  expect(result.playerToken).toHaveLength(48);
});

test("taken nickname is a typed conflict", async () => {
  const client = wireClient({
    services: {
      catchGame: catchGameServices({ register: async () => "nickname_taken" }),
    },
  });
  const [error] = await safe(client.catchGame.register({ nickname: "Маша" }));
  expect(error).toBeInstanceOf(CatchGameNicknameTakenError);
  expect(lastStatus()).toBe(409);
});

test("profane or malformed nicknames are rejected before the service", async () => {
  let calls = 0;
  const client = wireClient({
    services: {
      catchGame: catchGameServices({
        register: async () => {
          calls += 1;
          return "nickname_taken";
        },
      }),
    },
  });
  for (const nickname of ["а", "bad$$$", "сука"]) {
    const [error] = await safe(client.catchGame.register({ nickname }));
    expect(error).toMatchObject({ code: "BAD_REQUEST" });
  }
  expect(calls).toBe(0);
});

test("unknown player token is a typed not-found error", async () => {
  const client = wireClient({
    services: { catchGame: catchGameServices({ me: async () => null }) },
  });
  const [error] = await safe(
    client.catchGame.me({ playerToken: "b".repeat(48) }),
  );
  expect(error).toBeInstanceOf(CatchGamePlayerNotFoundError);
  expect(lastStatus()).toBe(404);
});

test("invalid round is a typed conflict", async () => {
  const client = wireClient({
    services: {
      catchGame: catchGameServices({
        finishRound: async () => "invalid_round",
      }),
    },
  });
  const [error] = await safe(
    client.catchGame.finishRound({
      playerToken: "b".repeat(48),
      roundId: "round-123456789",
      score: 4,
      caught: 4,
      goldenCaught: 0,
      missed: 2,
      maxCombo: 3,
      durationMs: 45_000,
    }),
  );
  expect(error).toBeInstanceOf(CatchGameRoundInvalidError);
  expect(lastStatus()).toBe(409);
});

test("service failure is typed and does not leak internals", async () => {
  const client = wireClient({
    services: {
      catchGame: catchGameServices({
        leaderboard: async () => {
          throw new Error("database password is secret");
        },
      }),
    },
  });
  const [error] = await safe(client.catchGame.leaderboard({ limit: 8 }));
  expect(error).toBeInstanceOf(CatchGameUnavailableError);
  expect(String(error)).not.toContain("password");
  expect(lastStatus()).toBe(503);
});
