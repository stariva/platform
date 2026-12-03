import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const CATCH_GAME_ROUND_STATUSES = [
  "active",
  "completed",
  "rejected",
  "expired",
] as const;
export type CatchGameRoundStatus = (typeof CATCH_GAME_ROUND_STATUSES)[number];

/**
 * Анонимные участники ловилки «Поймай, они не бьются!». Ника достаточно для
 * турнирной таблицы; токен браузера хранится только в виде хэша, чтобы утечка
 * базы не давала чужих ключей отправки результатов.
 */
export const catchGamePlayers = pgTable(
  "catch_game_players",
  {
    id: text("id").primaryKey(),
    nickname: text("nickname").notNull(),
    // Нормализованная форма для уникальности: регистр и повторные пробелы не создают «другого» ника.
    nicknameKey: text("nickname_key").notNull(),
    tokenHash: text("token_hash").notNull(),
    bestScore: integer("best_score").default(0).notNull(),
    bestCaught: integer("best_caught").default(0).notNull(),
    bestCombo: integer("best_combo").default(0).notNull(),
    roundsPlayed: integer("rounds_played").default(0).notNull(),
    bestAchievedAt: timestamp("best_achieved_at", { withTimezone: true }),
    lastPlayedAt: timestamp("last_played_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("catch_game_players_nickname_key_idx").on(table.nicknameKey),
    uniqueIndex("catch_game_players_token_hash_idx").on(table.tokenHash),
    index("catch_game_players_leaderboard_idx").on(
      table.bestScore.desc(),
      table.bestCaught.desc(),
      table.bestCombo.desc(),
    ),
  ],
);

/**
 * Серверная заявка раунда. Результат принимается только по живому round id:
 * так таблица защищена от прямой отправки произвольного счёта минимум одним
 * честным прохождением таймера и проверкой возможного максимума.
 */
export const catchGameRounds = pgTable(
  "catch_game_rounds",
  {
    id: text("id").primaryKey(),
    playerId: text("player_id")
      .references(() => catchGamePlayers.id, { onDelete: "cascade" })
      .notNull(),
    seed: integer("seed").notNull(),
    status: text("status", { enum: CATCH_GAME_ROUND_STATUSES })
      .default("active")
      .notNull(),
    score: integer("score").default(0).notNull(),
    caught: integer("caught").default(0).notNull(),
    goldenCaught: integer("golden_caught").default(0).notNull(),
    missed: integer("missed").default(0).notNull(),
    maxCombo: integer("max_combo").default(0).notNull(),
    durationMs: integer("duration_ms").default(0).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("catch_game_rounds_player_idx").on(table.playerId, table.startedAt),
    index("catch_game_rounds_active_idx").on(table.status, table.expiresAt),
  ],
);
