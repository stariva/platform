import { error, oc } from "@orpc/contract";
import { z } from "zod";

/** Публичная игра «Поймай, они не бьются!»: анонимный ник и серверно выданный раунд. */

export const CATCH_GAME_DURATION_MS = 45_000;
export const CATCH_GAME_ROUND_EXPIRES_MS = 90_000;
export const CATCH_GAME_LEADERBOARD_LIMIT = 8;

export const CatchGameNicknameTakenError = error("CATCH_GAME_NICKNAME_TAKEN", {
  message: "Этот ник уже занят. Выберите чуть более редкий.",
});

export const CatchGamePlayerNotFoundError = error(
  "CATCH_GAME_PLAYER_NOT_FOUND",
  { message: "Не нашли игрока. Введите ник ещё раз." },
);

export const CatchGameRoundInvalidError = error("CATCH_GAME_ROUND_INVALID", {
  message: "Этот раунд уже не засчитывается. Начните новый.",
});

export const CatchGameUnavailableError = error("CATCH_GAME_UNAVAILABLE", {
  message: "Турнир временно недоступен. Попробуйте ещё раз через минуту.",
});

const BLOCKED_NICKNAME_PARTS = [
  "хуй",
  "хуи",
  "хуё",
  "хуе",
  "пизд",
  "ебат",
  "ебан",
  "ёбан",
  "бляд",
  "сука",
  "fuck",
  "shit",
  "bitch",
  "cunt",
] as const;

/** Добрый публичный ник: буквы и цифры любых алфавитов, пробелы, точка и дефис. */
export const catchGameNicknameSchema = z
  .string()
  .trim()
  .min(2, "Ник короче двух букв")
  .max(16, "Ник длиннее 16 знаков")
  .regex(
    /^[\p{L}\p{N}](?:[\p{L}\p{N} .-]*[\p{L}\p{N}])?$/u,
    "В нике можно использовать буквы, цифры, пробел, точку и дефис",
  )
  .refine((value) => {
    const compact = value
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, "");
    return !BLOCKED_NICKNAME_PARTS.some((part) => compact.includes(part));
  }, "Выберите добрый ник — таблицу видят дети");

export const catchGamePlayerTokenSchema = z.string().min(32).max(128);

export const catchGamePlayerSchema = z.object({
  playerId: z.string(),
  nickname: z.string(),
  bestScore: z.number().int().nonnegative(),
  bestCaught: z.number().int().nonnegative(),
  bestCombo: z.number().int().nonnegative(),
  roundsPlayed: z.number().int().nonnegative(),
});

export const catchGameLeaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  playerId: z.string(),
  nickname: z.string(),
  score: z.number().int().nonnegative(),
  caught: z.number().int().nonnegative(),
  combo: z.number().int().nonnegative(),
  roundsPlayed: z.number().int().nonnegative(),
});

export const catchGameLeaderboardSchema = z.object({
  entries: z.array(catchGameLeaderboardEntrySchema),
  totalPlayers: z.number().int().nonnegative(),
});

export type CatchGamePlayer = z.infer<typeof catchGamePlayerSchema>;
export type CatchGameLeaderboardEntry = z.infer<
  typeof catchGameLeaderboardEntrySchema
>;
export type CatchGameLeaderboard = z.infer<typeof catchGameLeaderboardSchema>;

const leaderboardQuerySchema = z.object({
  limit: z.number().int().min(1).max(50).default(CATCH_GAME_LEADERBOARD_LIMIT),
});

const playerTokenInputSchema = z.object({
  playerToken: catchGamePlayerTokenSchema,
});

const roundResultInputSchema = playerTokenInputSchema.extend({
  roundId: z.string().min(12).max(80),
  score: z.number().int().min(0).max(200),
  caught: z.number().int().min(0).max(100),
  goldenCaught: z.number().int().min(0).max(30),
  missed: z.number().int().min(0).max(100),
  maxCombo: z.number().int().min(0).max(100),
  durationMs: z.number().int().min(1_000).max(70_000),
});

export type CatchGameFinishRoundInput = z.infer<typeof roundResultInputSchema>;

export const catchGameContract = {
  /** Турнирная таблица без входа: ники и результаты уже публичны. */
  leaderboard: oc
    .errors({
      [CatchGameUnavailableError.code]: CatchGameUnavailableError,
    })
    .input(leaderboardQuerySchema)
    .output(catchGameLeaderboardSchema),

  /** Создаёт анонимного игрока и возвращает секретный токен браузера. */
  register: oc
    .errors({
      [CatchGameNicknameTakenError.code]: CatchGameNicknameTakenError,
      [CatchGameUnavailableError.code]: CatchGameUnavailableError,
    })
    .input(z.object({ nickname: catchGameNicknameSchema }))
    .output(
      z.object({
        playerToken: catchGamePlayerTokenSchema,
        player: catchGamePlayerSchema,
        leaderboard: catchGameLeaderboardSchema,
      }),
    ),

  /** Возвращает игрока по токену браузера: так восстанавливается ник после перезагрузки. */
  me: oc
    .errors({
      [CatchGamePlayerNotFoundError.code]: CatchGamePlayerNotFoundError,
      [CatchGameUnavailableError.code]: CatchGameUnavailableError,
    })
    .input(playerTokenInputSchema)
    .output(
      z.object({
        player: catchGamePlayerSchema,
        leaderboard: catchGameLeaderboardSchema,
      }),
    ),

  /** Открывает серверный раунд: результат без живого roundId не принимается. */
  startRound: oc
    .errors({
      [CatchGamePlayerNotFoundError.code]: CatchGamePlayerNotFoundError,
      [CatchGameUnavailableError.code]: CatchGameUnavailableError,
    })
    .input(playerTokenInputSchema)
    .output(
      z.object({
        roundId: z.string(),
        seed: z.number().int(),
        durationMs: z.number().int().positive(),
        startedAt: z.iso.datetime(),
        expiresAt: z.iso.datetime(),
      }),
    ),

  /** Завершает раунд и возвращает обновлённое место в турнире. */
  finishRound: oc
    .errors({
      [CatchGamePlayerNotFoundError.code]: CatchGamePlayerNotFoundError,
      [CatchGameRoundInvalidError.code]: CatchGameRoundInvalidError,
      [CatchGameUnavailableError.code]: CatchGameUnavailableError,
    })
    .input(roundResultInputSchema)
    .output(
      z.object({
        player: catchGamePlayerSchema,
        rank: z.number().int().positive(),
        newBest: z.boolean(),
        leaderboard: catchGameLeaderboardSchema,
      }),
    ),
};
