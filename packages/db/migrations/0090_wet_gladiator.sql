CREATE TABLE "metrika_offline_uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_kind" text NOT NULL,
	"order_id" text NOT NULL,
	"goal" text NOT NULL,
	"client_id" text NOT NULL,
	"conversion_at" timestamp with time zone NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"uploading_id" bigint,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "metrika_offline_uploads_order_goal_idx" ON "metrika_offline_uploads" USING btree ("order_kind","order_id","goal");