import Image from "next/image";
import Link from "next/link";
import {
  ADVENT_PATH,
  adventCurrentDay,
  adventPhase,
  adventUnlockedDays,
} from "@/lib/advent";

function teaserLine(): string {
  const now = new Date();
  const phase = adventPhase(now);
  if (phase === "upcoming") {
    return "С 1 декабря — 14 окошек: каждый день история фигурки и промокод дня";
  }
  if (phase === "finished") {
    return "Все 14 окошек открыты — читайте истории фигурок-оберегов";
  }
  const day = adventCurrentDay(now);
  return `Сегодня открыто окошко ${day} из 14 — внутри промокод дня, который действует до полуночи`;
}

/**
 * Сезонный баннер адвент-календаря: ведёт на /advent с главной и страницы
 * новогодней коллекции. Текст подстраивается под фазу календаря.
 */
export function AdventTeaser() {
  const unlocked = adventUnlockedDays(new Date());
  return (
    <section
      className="mx-auto max-w-360 px-5 py-6 lg:px-12"
      aria-labelledby="advent-teaser-title"
    >
      <Link
        href={ADVENT_PATH}
        className="group flex items-center gap-5 overflow-hidden rounded-2xl border border-terracotta/25 bg-gradient-to-r from-terracotta/15 via-cream to-cream p-5 transition-colors hover:border-terracotta/50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-terracotta lg:gap-8 lg:p-6"
      >
        <span className="relative hidden size-20 shrink-0 sm:block lg:size-24">
          <Image
            src="/images/new-year/house.png"
            alt=""
            fill
            sizes="96px"
            className="object-contain transition-transform duration-500 motion-safe:group-hover:scale-110"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span
            id="advent-teaser-title"
            className="font-serif text-xl text-espresso lg:text-2xl"
          >
            Адвент-календарь «Сказочный терем»
          </span>
          <span className="text-sm text-taupe lg:text-base">
            {teaserLine()}
          </span>
        </span>
        {unlocked > 0 && (
          <span className="hidden shrink-0 rounded-full bg-terracotta/15 px-3 py-1 text-xs text-terracotta-dark md:block">
            Открыто {unlocked} из 14
          </span>
        )}
        <span className="shrink-0 text-sm text-espresso underline underline-offset-4">
          Открыть →
        </span>
      </Link>
    </section>
  );
}
