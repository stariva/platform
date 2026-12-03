CREATE TABLE "catch_game_players" (
	"id" text PRIMARY KEY NOT NULL,
	"nickname" text NOT NULL,
	"nickname_key" text NOT NULL,
	"token_hash" text NOT NULL,
	"best_score" integer DEFAULT 0 NOT NULL,
	"best_caught" integer DEFAULT 0 NOT NULL,
	"best_combo" integer DEFAULT 0 NOT NULL,
	"rounds_played" integer DEFAULT 0 NOT NULL,
	"best_achieved_at" timestamp with time zone,
	"last_played_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catch_game_rounds" (
	"id" text PRIMARY KEY NOT NULL,
	"player_id" text NOT NULL,
	"seed" integer NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"caught" integer DEFAULT 0 NOT NULL,
	"golden_caught" integer DEFAULT 0 NOT NULL,
	"missed" integer DEFAULT 0 NOT NULL,
	"max_combo" integer DEFAULT 0 NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "catch_game_rounds" ADD CONSTRAINT "catch_game_rounds_player_id_catch_game_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."catch_game_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catch_game_players_nickname_key_idx" ON "catch_game_players" USING btree ("nickname_key");--> statement-breakpoint
CREATE UNIQUE INDEX "catch_game_players_token_hash_idx" ON "catch_game_players" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "catch_game_players_leaderboard_idx" ON "catch_game_players" USING btree ("best_score" DESC NULLS LAST,"best_caught" DESC NULLS LAST,"best_combo" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "catch_game_rounds_player_idx" ON "catch_game_rounds" USING btree ("player_id","started_at");--> statement-breakpoint
CREATE INDEX "catch_game_rounds_active_idx" ON "catch_game_rounds" USING btree ("status","expires_at");