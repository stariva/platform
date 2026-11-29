CREATE TABLE "checkout_leads" (
	"id" text PRIMARY KEY NOT NULL,
	"cart_id" text NOT NULL,
	"user_id" text,
	"contact_name" text NOT NULL,
	"contact_phone" text NOT NULL,
	"contact_email" text,
	"comment" text,
	"items" jsonb NOT NULL,
	"delivery" jsonb,
	"order_id" text,
	"ip" text,
	"visitor" jsonb,
	"entry" jsonb,
	"attribution" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "checkout_leads" ADD CONSTRAINT "checkout_leads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_leads" ADD CONSTRAINT "checkout_leads_order_id_product_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."product_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "checkout_leads_cart_idx" ON "checkout_leads" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "checkout_leads_updated_idx" ON "checkout_leads" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "checkout_leads_user_id_idx" ON "checkout_leads" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "checkout_leads_order_id_idx" ON "checkout_leads" USING btree ("order_id");