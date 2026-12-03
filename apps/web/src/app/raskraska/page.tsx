import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { NEW_YEAR_PATH } from "@/lib/new-year";
import { RASKRASKA_FIGURE_COUNT, RASKRASKA_PATH } from "@/lib/raskraska";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { RaskraskaGame } from "./_components/raskraska-game";
import { RaskraskaPackForm } from "./_components/raskraska-pack-form";

// Игровая страница — вход рекламного и шареного трафика: отдаём из кэша,
// контуры и цены статичны, динамики почти нет.
export const revalidate = 300;

const RASKRASKA_TITLE = "Раскраска «Русская сказка» — онлайн и для печати";
const RASKRASKA_DESCRIPTION = `Раскрасьте настоящие контуры ёлочных фигурок: онлайн — в фирменный красно-молочный узор или свой, а для печати заберите PDF-пак всех ${RASKRASKA_FIGURE_COUNT} раскрасок. Бесплатно, для детей и взрослых.`;
const RASKRASKA_OG_IMAGE = `${SITE_URL}/images/new-year/og-russkaya-skazka.jpg`;

export const metadata: Metadata = {
  title: RASKRASKA_TITLE,
  description: RASKRASKA_DESCRIPTION,
  keywords: [
    "раскраска русская сказка",
    "новогодние раскраски",
    "раскраски для печати",
    "раскраска матрёшка",
    "раскраска снеговик",
    "раскраски для детей скачать pdf",
    "онлайн раскраска для детей",
    "новогодние раскраски распечатать",
    "раскраски в детский сад",
    "Stariva",
  ],
  alternates: { canonical: `${SITE_URL}${RASKRASKA_PATH}` },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    title: RASKRASKA_TITLE,
    description: RASKRASKA_DESCRIPTION,
    url: `${SITE_URL}${RASKRASKA_PATH}`,
    images: [
      {
        url: RASKRASKA_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "Раскраска «Русская сказка» — контуры ёлочных фигурок",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: RASKRASKA_TITLE,
    description: RASKRASKA_DESCRIPTION,
    images: [RASKRASKA_OG_IMAGE],
  },
};

const RASKRASKA_FAQ = [
  {
    question: "Правда, что контуры настоящие?",
    answer:
      "Да. Это те самые векторные профили, по которым в мастерской Stariva печатают небьющиеся ёлочные украшения: внешний силуэт и внутренний рельеф. Поэтому раскраска точно повторяет фигурку — можно раскрасить и сравнить с живой.",
  },
  {
    question: "Как работает онлайн-раскраска?",
    answer:
      "Выберите фигурку и цвет в палитре, затем кликайте по зонам контура. Кнопка «Фирменный узор» красит фигурку так, как её выпускает мастерская: образы русской сказки — в красный с молочным, зимний лес — в синий с белым. Результат можно скачать в PNG.",
  },
  {
    question: "Что в PDF-паке и как его получить?",
    answer: `В паке ${RASKRASKA_FIGURE_COUNT} страниц А4 — все фигурки с контурами коллекции: колокольчик, самовар, наличник, варежка, Дед Мороз, снеговик, лисичка и другие. Оставьте email — и кнопка скачивания откроется сразу, ждать письмо не нужно.`,
  },
  {
    question: "Можно ли использовать раскраски в детском саду или кружке?",
    answer:
      "Да, мы за! Распечатывайте сколько нужно для занятий, праздников и конкурсов. Особенно удобно для тематических уроков о народных промыслах: у каждой фигурки есть смысл — например, самовар к душевным беседам, а баранка к достатку.",
  },
  {
    question: "А живую фигурку можно купить?",
    answer:
      "Да. Фигурки печатают в мастерской Stariva из лёгкого небьющегося материала, узор вплавлен в форму и не стирается. Соберите набор от семи штук в конфигураторе или выберите готовый — «Сказочный терем», «Зимний лес», «Русскую сказку».",
  },
];

const GAME_STEPS = [
  {
    num: "01",
    title: "Выберите фигурку",
    text: `${RASKRASKA_FIGURE_COUNT} образов коллекции: нарядные фигурки русской сказки и синий зимний лес. У каждой — свой смысл.`,
  },
  {
    num: "02",
    title: "Кликайте по зонам",
    text: "Выберите цвет в палитре и красьте зоны контура. Зашли в тупик — начните заново или верните фирменный узор одной кнопкой.",
  },
  {
    num: "03",
    title: "Скачайте и покажите",
    text: "Готовую работу сохраняйте в PNG — покажите бабушке, отправьте в семейный чат или повесьте на холодильник.",
  },
] as const;

export default function RaskraskaPage() {
  return (
    <>
      <Header variant="solid" selectedSectionHref={NEW_YEAR_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Новогодние украшения", href: NEW_YEAR_PATH },
          { name: "Раскраска «Русская сказка»", href: RASKRASKA_PATH },
        ]}
      />
      <FAQJsonLd items={RASKRASKA_FAQ} />
      <main
        id="main-content"
        tabIndex={-1}
        className="ny-page raskraska-page bg-parchment pt-15 text-espresso lg:pt-17"
      >
        {/* ── Первый экран: игра сразу, без скролла ─────────────────── */}
        <section className="ny-section" aria-labelledby="raskraska-title">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-3xl text-center">
              <p className="ny-eyebrow">
                Игра-раскраска · настоящие контуры коллекции
              </p>
              <h1
                id="raskraska-title"
                className="font-serif text-[34px] leading-[1.04] tracking-[-0.03em] text-espresso sm:text-6xl"
              >
                Раскрасьте{" "}
                <span className="italic text-(--ny-accent)">
                  «Русскую сказку»
                </span>
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-taupe sm:text-lg">
                Это настоящие контуры фигурок — по ним в мастерской печатают
                небьющиеся украшения. Красьте онлайн в фирменный узор или свой,
                а для печати заберите пак всех {RASKRASKA_FIGURE_COUNT}{" "}
                раскрасок.
              </p>
            </div>
            <div className="mt-10 sm:mt-12">
              <Suspense
                fallback={
                  <div className="mx-auto min-h-96 w-full rounded-3xl border border-espresso/8 bg-white/90" />
                }
              >
                <RaskraskaGame />
              </Suspense>
            </div>
          </div>
        </section>

        {/* ── Лид-магнит: PDF-пак за email ──────────────────────────── */}
        <section
          id="pack"
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="pack-title"
        >
          <div className="mx-auto max-w-3xl text-center">
            <p className="ny-eyebrow">Для печати · бесплатно</p>
            <h2 id="pack-title" className="ny-heading">
              Пак «раскрась всю коллекцию» — {RASKRASKA_FIGURE_COUNT} страниц А4
            </h2>
            <p className="mx-auto mt-4 max-w-xl leading-relaxed text-taupe">
              Все фигурки одним PDF: разложены по страницам, с именем и смыслом
              каждого образа. Оставьте email — кнопка скачивания откроется
              сразу.
            </p>
            <div className="mt-8">
              <RaskraskaPackForm />
            </div>
            <p className="mx-auto mt-6 max-w-lg text-[13px] leading-snug text-taupe">
              Печатайте дома, в детском саду или кружке — сколько нужно копий.
              Письма будут редкими и по делу, отписка в один клик.
            </p>
          </div>
        </section>

        {/* ── Как работает игра ─────────────────────────────────────── */}
        <section className="ny-section" aria-labelledby="how-title">
          <div className="mx-auto max-w-4xl">
            <p className="ny-eyebrow text-center">Три простых шага</p>
            <h2 id="how-title" className="ny-heading text-center">
              Как устроена раскраска
            </h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-3 sm:gap-6">
              {GAME_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-2xl border border-espresso/8 bg-white p-6"
                >
                  <span className="font-serif text-3xl text-(--ny-accent)/40">
                    {step.num}
                  </span>
                  <h3 className="mt-3 font-medium text-espresso">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-taupe">
                    {step.text}
                  </p>
                </div>
              ))}
            </div>
            <p className="mx-auto mt-8 max-w-2xl text-center text-sm leading-relaxed text-taupe">
              Раскрашенные фигурки родители фотографируют и показывают —
              отмечайте нас, нам правда интересно, какой получилась ваша сказка.{" "}
              <Link
                href="#pack"
                className="text-espresso underline underline-offset-4 decoration-espresso/25 transition-colors hover:text-(--ny-accent)"
              >
                А для печати — пак выше
              </Link>
            </p>
          </div>
        </section>

        {/* ── Для педагогов — офлайн-канал ──────────────────────────── */}
        <section
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="teachers-title"
        >
          <div className="mx-auto grid max-w-4xl items-center gap-8 lg:grid-cols-2">
            <div className="relative overflow-hidden rounded-3xl">
              <Image
                src="/images/new-year/examples-hands.webp"
                alt="Фигурка коллекции «Русская сказка» в руках — тонкий рельеф узора"
                width={960}
                height={720}
                className="h-auto w-full object-cover"
              />
            </div>
            <div>
              <p className="ny-eyebrow">Педагогам и вожатым</p>
              <h2 id="teachers-title" className="ny-heading">
                Готовый материал для занятий
              </h2>
              <p className="mt-5 leading-relaxed text-taupe">
                У каждого образа есть смысл из народной традиции: баранка — к
                изобилию и гостеприимству, самовар — к душевным беседам, резной
                наличник — к теплу домашнего очага. Раскраска легко становится
                занятием о промыслах: сначала красим, потом рассказываем.
              </p>
              <ul className="mt-6 grid gap-3 text-sm leading-relaxed text-taupe">
                <li>
                  <span className="font-medium text-espresso">
                    {RASKRASKA_FIGURE_COUNT} контуров в одном PDF
                  </span>{" "}
                  — хватит на весь класс, каждому свой образ.
                </li>
                <li>
                  <span className="font-medium text-espresso">
                    Крупные зоны и тонкие детали
                  </span>{" "}
                  — посильно и малышам, и старшим.
                </li>
                <li>
                  <span className="font-medium text-espresso">
                    Бесплатно для занятий
                  </span>{" "}
                  — печатайте сколько нужно копий.
                </li>
              </ul>
              <div className="mt-7">
                <Button
                  asChild
                  size="lg"
                  className="min-h-12 rounded-2xl bg-(--ny-accent) text-white hover:bg-(--ny-deep)"
                >
                  <TrackedLink href="#pack" goal="raskraska_teachers_pack">
                    Забрать пак для занятий
                  </TrackedLink>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* ── О коллекции — переход на основной лендинг ─────────────── */}
        <section className="ny-section" aria-labelledby="collection-title">
          <div className="mx-auto grid max-w-4xl items-center gap-8 lg:grid-cols-2">
            <div>
              <p className="ny-eyebrow">Коллекция «Русская сказка»</p>
              <h2 id="collection-title" className="ny-heading">
                Такие же — только живые
              </h2>
              <p className="mt-5 leading-relaxed text-taupe">
                Раскрашенная фигурка существует и на самом деле: её печатают в
                мастерской Stariva. Украшения лёгкие и небьющиеся — выдержат
                падение с ветки, а узор вплавлен в форму и не стирается годами.
              </p>
              <p className="mt-4 leading-relaxed text-taupe">
                Фирменный узор — красный с молочным, у зимнего леса — синий с
                белым. Соберите набор от семи фигурок или выберите готовый —
                себе на ёлку или в подарок близким.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button
                  asChild
                  size="lg"
                  className="min-h-12 rounded-2xl bg-(--ny-accent) text-white hover:bg-(--ny-deep)"
                >
                  <TrackedLink
                    href={NEW_YEAR_PATH}
                    goal="raskraska_collection"
                    beforeLeave
                  >
                    Смотреть коллекцию
                  </TrackedLink>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="min-h-12 rounded-2xl border-espresso/15"
                >
                  <TrackedLink
                    href={`${NEW_YEAR_PATH}#configurator`}
                    goal="raskraska_configurator"
                    beforeLeave
                  >
                    Собрать свой набор
                  </TrackedLink>
                </Button>
              </div>
            </div>
            <div className="relative overflow-hidden rounded-3xl">
              <Image
                src="/images/new-year/collection-russkaya-skazka.webp"
                alt="Коллекция новогодних фигурок «Русская сказка» на еловых ветвях"
                width={960}
                height={720}
                className="h-auto w-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────────── */}
        <section
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="faq-title"
        >
          <div className="mx-auto max-w-3xl">
            <p className="ny-eyebrow">Частые вопросы</p>
            <h2 id="faq-title" className="ny-heading mb-8">
              О раскраске и паке
            </h2>
            <div className="space-y-3">
              {RASKRASKA_FAQ.map((item) => (
                <details
                  key={item.question}
                  className="group overflow-hidden rounded-xl border border-espresso/10 bg-white"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-espresso transition-colors hover:bg-sand">
                    <span className="text-sm font-medium leading-snug">
                      {item.question}
                    </span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className="shrink-0 transition-transform duration-200 group-open:rotate-180"
                    >
                      <path
                        d="M3 6l5 5 5-5"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </summary>
                  <div className="border-t border-espresso/8 px-5 pb-4 pt-3 text-sm leading-relaxed text-taupe">
                    {item.answer}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
