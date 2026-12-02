-- migrate:non-transactional
-- Индекс на живой таблице: CONCURRENTLY, чтобы синхронизация Директа не ждала.
-- Сбой CONCURRENTLY может оставить невалидный индекс: пересоздаём при повторе.
DROP INDEX CONCURRENTLY IF EXISTS "direct_stats_conversions_date_idx";--> statement-breakpoint
CREATE INDEX CONCURRENTLY "direct_stats_conversions_date_idx" ON "direct_stats" USING btree ("date") WHERE "direct_stats"."conversions" IS NOT NULL;