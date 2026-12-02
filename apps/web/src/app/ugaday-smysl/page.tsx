import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import {
  MEANING_QUIZ_PATH,
  MEANING_QUIZ_SIZE,
  meaningQuizFaq,
} from "@/lib/meaning-quiz";
import { NEW_YEAR_MATERIAL_COPY, NEW_YEAR_PATH } from "@/lib/new-year";
import { OBEREG_PATH, OBEREG_YEAR } from "@/lib/obereg";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { TREE_GAME_PATH } from "@/lib/tree-dressing";
import { MeaningQuizGame } from "./_components/meaning-quiz-game";

export const revalidate = 3600;

const QUIZ_TITLE = "Угадай смысл — викторина о новогодних оберегах";
const QUIZ_DESCRIPTION =
  "Что символизирует баранка? А какой образ приносит добрые вести? Викторина о 16 смыслах коллекции «Русская сказка»: угадай значения народных фигурок и собери свою семёрку оберегов.";
const QUIZ_OG_IMAGE = `${SITE_URL}/images/new-year/og-russkaya-skazka.jpg`;
const QUIZ_FAQ = meaningQuizFaq();

export const metadata: Metadata = {
  title: QUIZ_TITLE,
  description: QUIZ_DESCRIPTION,
  keywords: [
    "что символизирует баранка",
    "смысл новогодних украшений",
    "новогодние обереги значение",
    "викторина про новый год",
    "угадай смысл",
    "ёлочные игрушки со смыслом",
    "народные обереги",
    "русская сказка stariva",
    "что символизирует петух",
    "что символизирует варежка",
  ],
  alternates: { canonical: `${SITE_URL}${MEANING_QUIZ_PATH}` },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    title: "Угадай смысл — новогодняя викторина Stariva",
    description: QUIZ_DESCRIPTION,
    url: `${SITE_URL}${MEANING_QUIZ_PATH}`,
    images: [
      {
        url: QUIZ_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "Новогодние фигурки-обереги коллекции «Русская сказка» на еловых ветвях",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Угадай смысл — новогодняя викторина Stariva",
    description: QUIZ_DESCRIPTION,
    images: [QUIZ_OG_IMAGE],
  },
};

const GAME_STEPS = [
  {
    num: "01",
    title: "Образ или смысл",
    text: "Показываем фигурку и спрашиваем её значение — или наоборот: по смыслу нужно найти образ.",
  },
  {
    num: "02",
    title: "Четыре варианта",
    text: "Выбирайте один из четырёх ответов. Сразу после выбора показываем правильный смысл, чтобы он запомнился.",
  },
  {
    num: "03",
    title: "Счёт и семёрка",
    text: "В конце — результат из 16 и подборка разгаданных фигурок в семиячеечный подарочный футляр.",
  },
] as const;

export default function MeaningQuizPage() {
  return (
    <>
      <Header variant="solid" selectedSectionHref={NEW_YEAR_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Новогодние украшения", href: NEW_YEAR_PATH },
          { name: "Угадай смысл", href: MEANING_QUIZ_PATH },
        ]}
      />
      <FAQJsonLd items={QUIZ_FAQ} />
      <main
        id="main-content"
        tabIndex={-1}
        className="ny-page bg-parchment pt-15 text-espresso lg:pt-17"
      >
        <section
          className="ob-hero relative overflow-hidden"
          aria-labelledby="quiz-title"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden select-none lg:block"
          >
            <span className="ob-float absolute left-[4%] top-[12%] block w-24 opacity-90">
              <Image
                src="/images/new-year/bublik.png"
                alt=""
                width={192}
                height={192}
                className="h-auto w-full"
              />
            </span>
            <span
              className="ob-float absolute right-[5%] top-[9%] block w-24 opacity-90"
              style={{ animationDelay: "0.8s" }}
            >
              <Image
                src="/images/new-year/kokoshnik.png"
                alt=""
                width={192}
                height={192}
                className="h-auto w-full"
              />
            </span>
            <span
              className="ob-float absolute bottom-[10%] left-[7%] block w-20 opacity-80"
              style={{ animationDelay: "1.5s" }}
            >
              <Image
                src="/images/new-year/samovar.png"
                alt=""
                width={160}
                height={160}
                className="h-auto w-full"
              />
            </span>
            <span
              className="ob-float absolute bottom-[13%] right-[8%] block w-20 opacity-80"
              style={{ animationDelay: "0.4s" }}
            >
              <Image
                src="/images/new-year/varezhka.png"
                alt=""
                width={160}
                height={160}
                className="h-auto w-full"
              />
            </span>
          </div>

          <div className="relative mx-auto max-w-4xl px-5 pb-16 pt-10 text-center sm:pt-14 lg:pb-20">
            <p className="ny-eyebrow">
              Викторина по коллекции «Русская сказка»
            </p>
            <h1
              id="quiz-title"
              className="font-serif text-[48px] leading-[0.98] tracking-[-0.035em] text-espresso sm:text-7xl"
            >
              Угадай <span className="italic text-(--ny-accent)">смысл</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-taupe sm:text-lg">
              Что символизирует баранка? А какой образ приносит добрые вести?
              Пройдите {MEANING_QUIZ_SIZE} вопросов в двух направлениях и
              соберите свою семёрку оберегов из разгаданных фигурок.
            </p>
            <div className="mt-8 sm:mt-10">
              <MeaningQuizGame />
            </div>
          </div>
        </section>

        <section className="ny-section" aria-labelledby="how-title">
          <div className="mx-auto max-w-4xl">
            <p className="ny-eyebrow text-center">Как устроена викторина</p>
            <h2 id="how-title" className="ny-heading text-center">
              Сначала игра, потом знание смыслов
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
          </div>
        </section>

        <section
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="meanings-title"
        >
          <div className="mx-auto max-w-5xl">
            <p className="ny-eyebrow text-center">Все 16 образов</p>
            <h2 id="meanings-title" className="ny-heading text-center">
              Что символизируют фигурки коллекции
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-center text-sm leading-relaxed text-taupe sm:text-base">
              Эти смыслы встречаются в викторине. Можно подглядеть заранее — или
              вернуться после результата и проверить образы, которые не удалось
              разгадать.
            </p>
            <div className="mt-10 grid gap-3 lg:grid-cols-2">
              {QUIZ_FAQ.map((item) => (
                <details
                  key={item.question}
                  className="group self-start overflow-hidden rounded-2xl border border-espresso/10 bg-white"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-espresso transition-colors hover:bg-parchment/70">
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
                  <p className="border-t border-espresso/8 px-5 pb-4 pt-3 text-sm leading-relaxed text-taupe">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="ny-section" aria-labelledby="collection-title">
          <div className="mx-auto grid max-w-5xl items-center gap-8 lg:grid-cols-2">
            <div className="relative overflow-hidden rounded-3xl">
              <Image
                src="/images/new-year/collection-russkaya-skazka.webp"
                alt="Коллекция новогодних фигурок-оберегов «Русская сказка» на еловых ветвях"
                width={960}
                height={720}
                className="h-auto w-full object-cover"
              />
            </div>
            <div>
              <p className="ny-eyebrow">От игры — к настоящей ёлке</p>
              <h2 id="collection-title" className="ny-heading">
                Фигурки из викторины существуют на самом деле
              </h2>
              <p className="mt-5 leading-relaxed text-taupe">
                Все 16 образов красно-молочной коллекции «Русская сказка»
                изготавливают в мастерской Stariva на 3D-принтере.
                {` ${NEW_YEAR_MATERIAL_COPY}`}
              </p>
              <p className="mt-4 leading-relaxed text-taupe">
                Разгаданные в викторине фигурки можно сразу перенести в
                конфигуратор: семь образов ровно заполняют подарочный
                футляр-шкатулку. Если хочется другой игровой подборки,
                попробуйте оберег по дате рождения или нарядите виртуальную
                ёлку.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button
                  asChild
                  size="lg"
                  className="min-h-12 rounded-2xl bg-(--ny-accent) text-white hover:bg-(--ny-deep)"
                >
                  <TrackedLink
                    href={NEW_YEAR_PATH}
                    goal="meaning_quiz_collection"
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
                    href={OBEREG_PATH}
                    goal="meaning_quiz_to_obereg"
                    beforeLeave
                  >
                    Оберег на {OBEREG_YEAR} год
                  </TrackedLink>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="min-h-12 rounded-2xl border-espresso/15"
                >
                  <TrackedLink
                    href={TREE_GAME_PATH}
                    goal="meaning_quiz_to_tree_game"
                    beforeLeave
                  >
                    Нарядить ёлку
                  </TrackedLink>
                </Button>
              </div>
              <p className="mt-5 text-sm leading-relaxed text-taupe">
                Начать можно и с фигурок по отдельности:{" "}
                <Link
                  href={`${NEW_YEAR_PATH}#ornaments`}
                  className="text-espresso underline underline-offset-4 decoration-espresso/25 transition-colors hover:text-(--ny-accent)"
                >
                  все образы коллекции
                </Link>
                .
              </p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
