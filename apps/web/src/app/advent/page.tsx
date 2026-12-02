import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd } from "@/components/stariva/json-ld";
import {
  ADVENT_PATH,
  ADVENT_YEAR,
  adventCurrentDay,
  adventDayLabel,
  adventDays,
  adventDaysUntilStart,
  adventOrnament,
  adventOrnamentHref,
  adventPhase,
  adventUnlockedDays,
  pluralDays,
} from "@/lib/advent";
import { NEW_YEAR_PATH, ornamentImage } from "@/lib/new-year";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import {
  AdventCalendar,
  type AdventCalendarDay,
  type AdventLockedDay,
} from "./_components/advent-calendar";

// Открытые окошки зависят от московской полуночи — кэшировать страницу нельзя.
export const dynamic = "force-dynamic";

const ADVENT_TITLE = `Адвент-календарь «Сказочный терем» — 14 окошек с историями и бонусами`;
const ADVENT_DESCRIPTION =
  "С 1 по 14 декабря каждый день открывается одно окошко: фигурка из набора «Сказочный терем», история её смысла в народной традиции и промокод дня. Заглядывайте каждое утро — закрытые окошки уже ждут в сетке.";

export const metadata: Metadata = {
  title: ADVENT_TITLE,
  description: ADVENT_DESCRIPTION,
  alternates: { canonical: `${SITE_URL}${ADVENT_PATH}` },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    title: ADVENT_TITLE,
    description: ADVENT_DESCRIPTION,
    url: `${SITE_URL}${ADVENT_PATH}`,
    images: [
      {
        url: `${SITE_URL}/images/new-year/og-russkaya-skazka.jpg`,
        width: 1200,
        height: 630,
        alt: "Адвент-календарь «Сказочный терем» — 14 фигурок-оберегов",
      },
    ],
  },
};

function statusLine(
  phase: ReturnType<typeof adventPhase>,
  currentDay: number | null,
  now: Date,
): string {
  if (phase === "upcoming") {
    const left = adventDaysUntilStart(now);
    return `Первое окошко откроется 1 декабря в полночь по Москве — осталось ${left} ${pluralDays(left)}.`;
  }
  if (phase === "finished") {
    return "Все четырнадцать окошек открыты — можно прочитать историю каждой фигурки.";
  }
  return `Сегодня открыто окошко ${currentDay} — ${adventDayLabel(currentDay ?? 1)}. Промокод дня действует до полуночи по Москве.`;
}

export default function AdventPage() {
  const now = new Date();
  const phase = adventPhase(now);
  const unlocked = adventUnlockedDays(now);
  const currentDay = adventCurrentDay(now);

  const days = adventDays.map((entry): AdventCalendarDay | AdventLockedDay => {
    const label = adventDayLabel(entry.day);
    if (entry.day > unlocked) {
      return { day: entry.day, label, locked: true };
    }
    const ornament = adventOrnament(entry);
    return {
      day: entry.day,
      label,
      locked: false,
      ornamentId: entry.ornamentId,
      name: ornament.name,
      image: ornamentImage(entry.ornamentId),
      meaning: ornament.meaning,
      detail: ornament.detail,
      tale: entry.tale,
      promoCode: entry.promoCode,
      discountPercent: entry.discountPercent,
      href: adventOrnamentHref(entry),
    };
  });

  return (
    <>
      <Header variant="solid" selectedSectionHref={ADVENT_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Адвент-календарь", href: ADVENT_PATH },
        ]}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="bg-parchment pt-15 text-espresso lg:pt-17"
      >
        <section className="mx-auto max-w-360 px-5 pb-4 pt-10 lg:px-12 lg:pt-16">
          <p className="text-xs uppercase tracking-[0.15em] text-taupe">
            Декабрь {ADVENT_YEAR} · 14 окошек
          </p>
          <h1 className="mt-3 max-w-3xl font-serif text-4xl leading-tight lg:text-6xl">
            Адвент-календарь
            <br />
            «Сказочный терем»
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-taupe">
            Четырнадцать фигурок-оберегов — четырнадцать окошек. Каждое утро с 1
            по 14 декабря открывается одно: внутри история смысла фигурки в
            народной традиции и промокод дня. Закрытые окошки уже стоят в сетке
            — интрига до самой середины декабря.
          </p>
          <p
            role="status"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-terracotta/10 px-4 py-2 text-sm text-terracotta-dark"
          >
            {statusLine(phase, currentDay, now)}
          </p>
        </section>

        <section
          aria-label="Окошки адвент-календаря"
          className="mx-auto max-w-360 px-5 py-8 lg:px-12"
        >
          <AdventCalendar days={days} currentDay={currentDay} phase={phase} />
        </section>

        <section
          aria-labelledby="advent-how-title"
          className="mx-auto max-w-360 px-5 py-12 lg:px-12"
        >
          <h2 id="advent-how-title" className="font-serif text-3xl lg:text-4xl">
            Как это работает
          </h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-3">
            <li className="rounded-2xl border border-birch bg-cream p-6">
              <p className="font-serif text-xl text-terracotta-dark">1</p>
              <p className="mt-2 font-medium">Заглядывайте каждое утро</p>
              <p className="mt-2 text-sm leading-relaxed text-taupe">
                В полночь по Москве открывается новое окошко. Прошедшие дни
                остаются открытыми — истории можно перечитать в любой момент.
              </p>
            </li>
            <li className="rounded-2xl border border-birch bg-cream p-6">
              <p className="font-serif text-xl text-terracotta-dark">2</p>
              <p className="mt-2 font-medium">Забирайте промокод дня</p>
              <p className="mt-2 text-sm leading-relaxed text-taupe">
                В каждом окошке — код со скидкой, который действует только в
                свои сутки. Введите его в заказе на быстрой оплате.
              </p>
            </li>
            <li className="rounded-2xl border border-birch bg-cream p-6">
              <p className="font-serif text-xl text-terracotta-dark">3</p>
              <p className="mt-2 font-medium">Собирайте свой терем</p>
              <p className="mt-2 text-sm leading-relaxed text-taupe">
                Каждая фигурка — оберег со смыслом. Понравившуюся можно добавить
                в набор в конфигураторе — фигурки печатаются партиями от 7 штук.
              </p>
            </li>
          </ol>
          <p className="mt-8">
            <Link
              href={NEW_YEAR_PATH}
              className="text-espresso underline underline-offset-4"
            >
              Вся новогодняя коллекция «Русская сказка» →
            </Link>
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
