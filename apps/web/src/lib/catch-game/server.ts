import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@stariva/db";
import { createDatabase } from "@stariva/db/client";
import { catchGamePlayers, catchGameRounds } from "@stariva/db/schema";
import type { CatchGameServices } from "@stariva/web-api";
import {
  CATCH_GAME_DURATION_MS,
  CATCH_GAME_LEADERBOARD_LIMIT,
  CATCH_GAME_ROUND_EXPIRES_MS,
  type CatchGameFinishRoundInput,
  type CatchGameLeaderboard,
  type CatchGamePlayer,
} from "@stariva/web-api/contract";
import { and, asc, count, desc, eq, gt, sql } from "drizzle-orm";
import { plausibleCatchGameResult } from "@/lib/catch-game";

function hashPlayerToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeNickname(nickname: string): string {
  return nickname.normalize("NFKC").trim().replace(/\s+/g, " ");
}

function nicknameKey(nickname: string): string {
  return normalizeNickname(nickname).toLowerCase();
}

function playerShape(
  row: typeof catchGamePlayers.$inferSelect,
): CatchGamePlayer {
  return {
    playerId: row.id,
    nickname: row.nickname,
    bestScore: row.bestScore,
    bestCaught: row.bestCaught,
    bestCombo: row.bestCombo,
    roundsPlayed: row.roundsPlayed,
  };
}

/** Neon HTTP не умеет интерактивные транзакции — раунды идут через TCP-драйвер. */
let transactionalDb: ReturnType<typeof createDatabase> | undefined;
function transactionDb(): ReturnType<typeof createDatabase> {
  transactionalDb ??= createDatabase("node");
  return transactionalDb;
}

async function leaderboard(limit = CATCH_GAME_LEADERBOARD_LIMIT) {
  const rows = await db
    .select()
    .from(catchGamePlayers)
    .where(gt(catchGamePlayers.roundsPlayed, 0))
    .orderBy(
      desc(catchGamePlayers.bestScore),
      desc(catchGamePlayers.bestCaught),
      desc(catchGamePlayers.bestCombo),
      asc(catchGamePlayers.bestAchievedAt),
      asc(catchGamePlayers.createdAt),
      asc(catchGamePlayers.id),
    )
    .limit(limit);
  const [total] = await db
    .select({ total: count() })
    .from(catchGamePlayers)
    .where(gt(catchGamePlayers.roundsPlayed, 0));

  return {
    entries: rows.map((row, index) => ({
      rank: index + 1,
      playerId: row.id,
      nickname: row.nickname,
      score: row.bestScore,
      caught: row.bestCaught,
      combo: row.bestCombo,
      roundsPlayed: row.roundsPlayed,
    })),
    totalPlayers: total?.total ?? 0,
  } satisfies CatchGameLeaderboard;
}

async function playerRank(
  player: typeof catchGamePlayers.$inferSelect,
): Promise<number> {
  const result = (await db.execute(sql`
    select rank::int as rank
    from (
      select id, row_number() over (
        order by best_score desc, best_caught desc, best_combo desc,
          best_achieved_at asc nulls last, created_at asc, id asc
      ) as rank
      from catch_game_players
      where rounds_played > 0
    ) ranked
    where id = ${player.id}
  `)) as { rows: { rank: number | string }[] };
  return Number(result.rows[0]?.rank ?? 1);
}

async function registerCatchGamePlayer(input: { nickname: string }) {
  const nickname = normalizeNickname(input.nickname);
  const playerToken = randomBytes(32).toString("base64url");
  const id = randomUUID();

  const [inserted] = await db
    .insert(catchGamePlayers)
    .values({
      id,
      nickname,
      nicknameKey: nicknameKey(nickname),
      tokenHash: hashPlayerToken(playerToken),
    })
    .onConflictDoNothing({ target: catchGamePlayers.nicknameKey })
    .returning({ id: catchGamePlayers.id });
  if (!inserted) return "nickname_taken" as const;

  const player: CatchGamePlayer = {
    playerId: id,
    nickname,
    bestScore: 0,
    bestCaught: 0,
    bestCombo: 0,
    roundsPlayed: 0,
  };
  return {
    playerToken,
    player,
    leaderboard: await leaderboard(),
  };
}

async function playerByToken(token: string) {
  const [player] = await db
    .select()
    .from(catchGamePlayers)
    .where(eq(catchGamePlayers.tokenHash, hashPlayerToken(token)))
    .limit(1);
  return player;
}

async function startCatchGameRound(input: { playerToken: string }) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CATCH_GAME_ROUND_EXPIRES_MS);
  const roundId = randomUUID();
  const seed = randomBytes(4).readUInt32BE(0) % 2_147_483_647;

  return transactionDb().transaction(async (tx) => {
    const [player] = await tx
      .select()
      .from(catchGamePlayers)
      .where(eq(catchGamePlayers.tokenHash, hashPlayerToken(input.playerToken)))
      .limit(1)
      .for("update");
    if (!player) return null;

    // Один игрок — один живой раунд: повторное «Играть» закрывает старую попытку.
    await tx
      .update(catchGameRounds)
      .set({ status: "expired" })
      .where(
        and(
          eq(catchGameRounds.playerId, player.id),
          eq(catchGameRounds.status, "active"),
        ),
      );

    await tx.insert(catchGameRounds).values({
      id: roundId,
      playerId: player.id,
      seed,
      startedAt: now,
      expiresAt,
    });

    return {
      roundId,
      seed,
      durationMs: CATCH_GAME_DURATION_MS,
      startedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };
  });
}

function roundIsBetter(
  input: CatchGameFinishRoundInput,
  player: typeof catchGamePlayers.$inferSelect,
): boolean {
  if (input.score !== player.bestScore) return input.score > player.bestScore;
  if (input.caught !== player.bestCaught) {
    return input.caught > player.bestCaught;
  }
  return input.maxCombo > player.bestCombo;
}

async function finishCatchGameRound(input: CatchGameFinishRoundInput) {
  const now = new Date();
  const finished = await transactionDb().transaction(async (tx) => {
    const [player] = await tx
      .select()
      .from(catchGamePlayers)
      .where(eq(catchGamePlayers.tokenHash, hashPlayerToken(input.playerToken)))
      .limit(1)
      .for("update");
    if (!player) return "player_not_found" as const;

    const [round] = await tx
      .select()
      .from(catchGameRounds)
      .where(
        and(
          eq(catchGameRounds.id, input.roundId),
          eq(catchGameRounds.playerId, player.id),
        ),
      )
      .limit(1)
      .for("update");
    if (round?.status !== "active") {
      const sameCompletedResult =
        round?.status === "completed" &&
        round.score === input.score &&
        round.caught === input.caught &&
        round.goldenCaught === input.goldenCaught &&
        round.missed === input.missed &&
        round.maxCombo === input.maxCombo &&
        round.durationMs === input.durationMs;
      if (sameCompletedResult) return { player, newBest: false };
      return "invalid_round" as const;
    }

    const reject = async () => {
      await tx
        .update(catchGameRounds)
        .set({ status: "rejected", completedAt: now })
        .where(eq(catchGameRounds.id, round.id));
      return "invalid_round" as const;
    };

    const serverElapsedMs = now.getTime() - round.startedAt.getTime();
    if (now > round.expiresAt) {
      await tx
        .update(catchGameRounds)
        .set({ status: "expired", completedAt: now })
        .where(eq(catchGameRounds.id, round.id));
      return "invalid_round" as const;
    }
    if (
      serverElapsedMs < CATCH_GAME_DURATION_MS - 1_500 ||
      input.durationMs < CATCH_GAME_DURATION_MS - 1_200 ||
      !plausibleCatchGameResult(round.seed, input)
    ) {
      return reject();
    }

    await tx
      .update(catchGameRounds)
      .set({
        status: "completed",
        score: input.score,
        caught: input.caught,
        goldenCaught: input.goldenCaught,
        missed: input.missed,
        maxCombo: input.maxCombo,
        durationMs: input.durationMs,
        completedAt: now,
      })
      .where(eq(catchGameRounds.id, round.id));

    const newBest = input.score > 0 && roundIsBetter(input, player);
    const nextBest = newBest
      ? {
          bestScore: input.score,
          bestCaught: input.caught,
          bestCombo: input.maxCombo,
          bestAchievedAt: now,
        }
      : {};
    const [updated] = await tx
      .update(catchGamePlayers)
      .set({
        ...nextBest,
        roundsPlayed: player.roundsPlayed + 1,
        lastPlayedAt: now,
        updatedAt: now,
      })
      .where(eq(catchGamePlayers.id, player.id))
      .returning();

    return updated ? { player: updated, newBest } : ("invalid_round" as const);
  });

  if (finished === "player_not_found" || finished === "invalid_round") {
    return finished;
  }

  return {
    player: playerShape(finished.player),
    rank: await playerRank(finished.player),
    newBest: finished.newBest,
    leaderboard: await leaderboard(),
  };
}

export const catchGameServices: CatchGameServices = {
  leaderboard: ({ limit }) => leaderboard(limit),
  register: registerCatchGamePlayer,
  me: async ({ playerToken }) => {
    const player = await playerByToken(playerToken);
    if (!player) return null;
    return {
      player: playerShape(player),
      leaderboard: await leaderboard(),
    };
  },
  startRound: startCatchGameRound,
  finishRound: finishCatchGameRound,
};
