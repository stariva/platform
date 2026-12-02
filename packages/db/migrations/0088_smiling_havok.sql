CREATE TABLE "ad_campaign_direct_ids" (
	"campaign_id" text NOT NULL,
	"direct_campaign_id" bigint NOT NULL,
	CONSTRAINT "ad_campaign_direct_ids_campaign_id_direct_campaign_id_pk" PRIMARY KEY("campaign_id","direct_campaign_id")
);
--> statement-breakpoint
ALTER TABLE "ad_campaign_direct_ids" ADD CONSTRAINT "ad_campaign_direct_ids_campaign_id_ad_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."ad_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_campaign_direct_ids_direct_campaign_idx" ON "ad_campaign_direct_ids" USING btree ("direct_campaign_id");