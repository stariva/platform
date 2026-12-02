ALTER TABLE "product_orders" ADD COLUMN "requested_at" timestamp;--> statement-breakpoint
-- Заявки, созданные до колонки: мгновенный заказ одобрен в момент создания,
-- заявку мастер одобряет позже или ещё не одобрила. Счёт, выставленный
-- по заявке из админки, всегда заявка.
UPDATE "product_orders" SET "requested_at" = "created_at" WHERE "kind" = 'made_to_order' AND ("request_number" IS NOT NULL OR "approved_at" IS NULL OR "approved_at" > "created_at" + interval '1 minute');
