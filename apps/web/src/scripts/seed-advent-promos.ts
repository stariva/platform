/**
 * Заводит промокоды адвент-календаря «Сказочный терем» в `promo_codes`:
 * TEREM01…TEREM14, каждый действует только в свои сутки по Москве.
 *
 *   bun run seed:advent
 *
 * Идемпотентно: повторный запуск обновляет окна и процент по расписанию
 * из `src/lib/advent.ts`, не трогая `usedCount` и остальные коды.
 */
import { db, promoCodes } from "@stariva/db";
import {
  ADVENT_YEAR,
  adventDayEndsAt,
  adventDayStartsAt,
  adventDays,
} from "../lib/advent";

const rows = adventDays.map((entry) => ({
  code: entry.promoCode,
  description: `Адвент-календарь «Сказочный терем» ${ADVENT_YEAR}, окошко ${entry.day}: −${entry.discountPercent}% только ${entry.day} декабря`,
  discountType: "percent" as const,
  discountValue: entry.discountPercent,
  active: true,
  startsAt: adventDayStartsAt(entry.day),
  endsAt: adventDayEndsAt(entry.day),
}));

for (const row of rows) {
  await db
    .insert(promoCodes)
    .values(row)
    .onConflictDoUpdate({
      target: promoCodes.code,
      set: {
        description: row.description,
        discountType: row.discountType,
        discountValue: row.discountValue,
        active: row.active,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
      },
    });
  console.log(
    `${row.code}: −${row.discountValue}% ${row.startsAt.toISOString()} → ${row.endsAt.toISOString()}`,
  );
}

console.log(`Готово: ${rows.length} промокодов адвент-календаря`);
process.exit(0);
