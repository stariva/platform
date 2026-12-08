CREATE TABLE "review_import_exclusions" (
	"source" "review_source" NOT NULL,
	"external_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_import_exclusions_source_external_id_pk" PRIMARY KEY("source","external_id")
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "videos" jsonb DEFAULT '[]'::jsonb NOT NULL;