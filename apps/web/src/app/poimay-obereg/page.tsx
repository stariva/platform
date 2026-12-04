import {
  BellIcon,
  type LucideIcon,
  SnowflakeIcon,
  StarIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { CATCH_GAME_PATH, CATCH_GAME_TITLE } from "@/lib/catch-game";
import {
  NEW_YEAR_MATERIAL_COPY,
  NEW_YEAR_PATH,
  ornaments,
  pluralOrnaments,
} from "@/lib/new-year";
import { OBEREG_PATH, OBEREG_YEAR } from "@/lib/obereg";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { TREE_GAME_PATH } from "@/lib/tree-dressing";
import { CatchGame } from "./_components/catch-game";

export const revalidate = 3600;

const CATCH_DESCRIPTION =
  "Новогодняя турнирная ловилка для детей и взрослых: фигурки-обереги падают всё быстрее, а вы ловите их корзиной одним пальцем. Промах не страшен — игрушка весело отскакивает, потому что не бьётся. Введите ник, поймайте золотую козу и попадите в турнирную таблицу.";
const CATCH_OG_IMAGE = `${SITE_URL}/images/new-year/og-russkaya-skazka.jpg`;

export const metadata: Metadata = {
  title: `${CATCH_GAME_TITLE} — турнирная новогодняя игра`,
  description: CATCH_DESCRIPTION,
  keywords: [
    "новогодняя игра для детей",
    "ловилка новогодняя",
    "игра для детей 3 года",
    "игра для детей 7 лет",
    "небьющиеся ёлочные игрушки",
    "новогодний турнир",
    "поймай игрушку игра",
    "ёлочные игрушки со смыслом",
    "русская сказка stariva",
  ],
  alternates: { canonical: `${SITE_URL}${CATCH_GAME_PATH}` },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    title: `${CATCH_GAME_TITLE} — новогодняя ловилка Stariva`,
    description: CATCH_DESCRIPTION,
    url: `${SITE_URL}${CATCH_GAME_PATH}`,
    images: [
      {
        url: CATCH_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "Новогодние фигурки-обереги коллекции «Русская сказка» на еловых ветвях",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${CATCH_GAME_TITLE} — новогодняя ловилка Stariva`,
    description: CATCH_DESCRIPTION,
    images: [CATCH_OG_IMAGE],
  },
};

const GAME_STEPS = [
  {
    num: "01",
    title: "Введите ник",
    text: "Он появится в турнирной таблице. Без почты, регистрации и лишних данных — можно играть всей семьёй по очереди.",
  },
  {
    num: "02",
    title: "Ловите одним пальцем",
    text: "Корзина следует за пальцем, мышью или стрелками клавиатуры. Обычная фигурка — 1 очко, золотая коза — 3.",
  },
  {
    num: "03",
    title: "Успейте за финальный рывок",
    text: "Раунд длится 45 секунд и постепенно разгоняется: первые секунды фигурки падают неспешно, к финалу летят почти вдвое быстрее. Лучший результат ника сохраняется в турнире.",
  },
] as const;

const CATCH_BONUSES: readonly {
  title: string;
  text: string;
  Icon: LucideIcon;
  iconClassName: string;
}[] = [
  {
    title: "Снежинка — «Мороз»",
    text: "На 4 секунды всё падает вдвое медленнее — успевайте ловить.",
    Icon: SnowflakeIcon,
    iconClassName: "bg-[#2f8bb5]",
  },
  {
    title: "Звезда — «Шире»",
    text: "Корзина становится шире на 7 секунд.",
    Icon: StarIcon,
    iconClassName: "bg-[#d9a441]",
  },
  {
    title: "Колокольчик — «Магнит»",
    text: "5 секунд фигурки рядом с корзиной сами тянутся к ней.",
    Icon: BellIcon,
    iconClassName: "bg-[#3f9d6b]",
  },
];

const CATCH_FAQ = [
  {
    question: "Правда, что фигурки не разбиваются?",
    answer:
      "Правда. В игре каждая пропущенная фигурка отскакивает с подписью «не бьются!» — и настоящие украшения ведут себя так же спокойно: они напечатаны в мастерской, лёгкие и не разлетаются на острые осколки, как стекло.",
  },
  {
    question: "Для какого возраста подходит игра?",
    answer:
      "Механика рассчитана на детей примерно 3–7 лет: один палец, крупные фигурки, широкая корзина и никаких штрафов за промах. Но турнирная таблица делает игру азартной и для взрослых.",
  },
  {
    question: "Как считаются очки?",
    answer:
      "Обычная пойманная фигурка даёт 1 очко, золотая коза — 3 очка. Промах не отнимает очки и не заканчивает раунд: фигурка просто весело отскакивает. Раунд длится 45 секунд.",
  },
  {
    question: "Как считается серия без промаха?",
    answer:
      "Серия — это фигурки, пойманные подряд. Если одна отскочила от пола, серия начинается заново. Очки серия не добавляет, но помогает в таблице: при равном счёте и равном числе пойманных фигурок выше тот, у кого серия длиннее.",
  },
  {
    question: "Что дают снежинка, звезда и колокольчик?",
    answer:
      "Это особые фигурки: они светятся кольцом. Снежинка на 4 секунды замедляет падение, звезда на 7 секунд расширяет корзину, а колокольчик 5 секунд притягивает к ней соседние фигурки. Пойманная особая фигурка тоже даёт 1 очко.",
  },
  {
    question: "Правда, что к концу раунда становится быстрее?",
    answer:
      "Да. Первые секунды фигурки падают неспешно и редко, чтобы ребёнок освоился, а к финалу летят почти вдвое быстрее и чаще. Последние десять секунд — финальный рывок, таймер в этот момент пульсирует.",
  },
  {
    question: "Как работает турнирная таблица?",
    answer:
      "Перед первой игрой вы вводите ник. После раунда лучший результат этого ника сохраняется в таблице. Если два игрока набрали одинаковый счёт, выше тот, кто поймал больше фигурок; затем смотрим на лучшую серию без промаха.",
  },
  {
    question: "Можно ли обмануть таблицу?",
    answer:
      "Просто отправить произвольный счёт нельзя. Перед игрой сервер открывает раунд с собственным номером и раскладкой падений, а после финиша проверяет время и максимально возможный результат. Это честная любительская защита для семейного турнира.",
  },
  {
    question: "Нужно ли оставлять почту или телефон?",
    answer:
      "Нет. Мы просим только публичный ник длиной до 16 знаков. Пожалуйста, не используйте фамилию, телефон или другие личные данные — таблицу видят все посетители.",
  },
  {
    question: "Можно ли купить фигурки из игры?",
    answer:
      "Да. Все образы взяты из коллекции «Русская сказка»: их печатают в мастерской Stariva за 1–2 дня. Можно собрать набор из семи и более фигурок в конфигураторе и добавить подарочный футляр-шкатулку.",
  },
];

export default function CatchGamePage() {
  return (
    <>
      <Header variant="solid" selectedSectionHref={NEW_YEAR_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Новогодние украшения", href: NEW_YEAR_PATH },
          { name: CATCH_GAME_TITLE, href: CATCH_GAME_PATH },
        ]}
      />
      <FAQJsonLd items={CATCH_FAQ} />
      <main
        id="main-content"
        tabIndex={-1}
        className="ny-page bg-parchment pt-15 text-espresso lg:pt-17"
      >
        {/* ── Игра во весь первый экран ─────────────────────────────── */}
        <section aria-label={`Игра «${CATCH_GAME_TITLE}»`}>
          <CatchGame />
        </section>

        {/* ── Правила турнира ───────────────────────────────────────── */}
        <section className="ny-section" aria-labelledby="catch-how-title">
          <div className="mx-auto max-w-4xl">
            <p className="ny-eyebrow text-center">Правила турнира</p>
            <h2 id="catch-how-title" className="ny-heading text-center">
              Просто для ребёнка, азартно для взрослых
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
              Ничья разрешается честно: сначала смотрим на счёт, затем на
              количество пойманных фигурок и самую длинную серию без промаха.
            </p>

            <div className="mt-10 rounded-3xl border border-espresso/8 bg-white p-6 sm:p-8">
              <h3 className="font-serif text-2xl text-espresso">
                Особые фигурки
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-taupe">
                Три образа из коллекции ловятся как обычные, но на несколько
                секунд меняют раунд.
              </p>
              <ul className="mt-6 grid gap-5 sm:grid-cols-3">
                {CATCH_BONUSES.map((bonus) => (
                  <li key={bonus.title} className="flex gap-3">
                    <span
                      className={`grid size-11 shrink-0 place-items-center rounded-2xl text-white ${bonus.iconClassName}`}
                    >
                      <bonus.Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-medium text-espresso">{bonus.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-taupe">
                        {bonus.text}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── Продающая механика промаха ────────────────────────────── */}
        <section
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="catch-product-title"
        >
          <div className="mx-auto grid max-w-4xl items-center gap-8 lg:grid-cols-2">
            <div>
              <p className="ny-eyebrow">Почему «не бьются» — главное в игре</p>
              <h2 id="catch-product-title" className="ny-heading">
                Промах здесь не пугает, а доказывает
              </h2>
              <p className="mt-5 leading-relaxed text-taupe">
                В обычной ловилке пропустил — и проиграл. Здесь фигурка упала,
                весело отскочила и напомнила главное: она не бьётся. Поэтому
                даже неудача ребёнка работает как честная демонстрация продукта.
              </p>
              <p className="mt-4 leading-relaxed text-taupe">
                {NEW_YEAR_MATERIAL_COPY} В коллекции {ornaments.length}{" "}
                {pluralOrnaments(ornaments.length)} — от петуха, хранителя
                достатка, до козы, знака весёлого и щедрого года.
              </p>
              <ul className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {[
                  [
                    "Небьющиеся",
                    "Не разлетаются на острые осколки при падении.",
                  ],
                  ["Лёгкие", "Не оттягивают ветку, высота фигурок 8–10 см."],
                  [
                    "Со смыслом",
                    "Каждый образ — доброе пожелание из народной традиции.",
                  ],
                  ["Быстро", "Изготовим за 1–2 дня и отправим Ozon Доставкой."],
                ].map(([title, text]) => (
                  <li
                    key={title}
                    className="text-sm leading-relaxed text-taupe"
                  >
                    <span className="block font-medium text-espresso">
                      {title}
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button
                  asChild
                  size="lg"
                  className="min-h-12 rounded-2xl bg-(--ny-accent) text-white hover:bg-(--ny-deep)"
                >
                  <TrackedLink
                    href={`${NEW_YEAR_PATH}#configurator`}
                    goal="catch_page_configurator"
                    beforeLeave
                  >
                    Собрать набор фигурок
                  </TrackedLink>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="min-h-12 rounded-2xl border-espresso/15"
                >
                  <TrackedLink
                    href={NEW_YEAR_PATH}
                    goal="catch_page_collection"
                    beforeLeave
                  >
                    Смотреть коллекцию
                  </TrackedLink>
                </Button>
              </div>
            </div>
            <div className="relative overflow-hidden rounded-3xl">
              <Image
                src="/images/new-year/examples-hands.webp"
                alt="Небьющаяся красно-молочная новогодняя фигурка в руках ребёнка"
                width={960}
                height={720}
                className="h-auto w-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* ── Другие игры коллекции ─────────────────────────────────── */}
        <section className="ny-section" aria-labelledby="catch-more-title">
          <div className="mx-auto max-w-4xl text-center">
            <p className="ny-eyebrow">Ещё три зимние игры</p>
            <h2 id="catch-more-title" className="ny-heading">
              Продолжите путешествие по коллекции
            </h2>
            <div className="mt-9 grid gap-4 sm:grid-cols-3">
              <Link
                href={OBEREG_PATH}
                className="rounded-2xl border border-espresso/8 bg-white p-6 text-left transition-colors hover:border-(--ny-accent)/30"
              >
                <h3 className="font-serif text-xl text-espresso">
                  Оберег на {OBEREG_YEAR} год
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  Подборка семи фигурок по дате рождения — коза и шесть образов
                  под ваше число.
                </p>
              </Link>
              <Link
                href={TREE_GAME_PATH}
                className="rounded-2xl border border-espresso/8 bg-white p-6 text-left transition-colors hover:border-(--ny-accent)/30"
              >
                <h3 className="font-serif text-xl text-espresso">
                  Наряди свою ёлку
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  Уютная игра-открытка: повесьте обереги на виртуальную ель и
                  получите пожелание.
                </p>
              </Link>
              <Link
                href={`${NEW_YEAR_PATH}#ornaments`}
                className="rounded-2xl border border-espresso/8 bg-white p-6 text-left transition-colors hover:border-(--ny-accent)/30"
              >
                <h3 className="font-serif text-xl text-espresso">
                  Все образы коллекции
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  Рассмотрите фигурки, их смыслы и соберите набор для своей
                  ёлки.
                </p>
              </Link>
            </div>
          </div>
        </section>

        {/* ── FAQ ───────────────────────────────────────────────────── */}
        <section
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="catch-faq-title"
        >
          <div className="mx-auto max-w-3xl">
            <p className="ny-eyebrow">Частые вопросы</p>
            <h2 id="catch-faq-title" className="ny-heading mb-8">
              Об игре, турнире и фигурках
            </h2>
            <div className="space-y-3">
              {CATCH_FAQ.map((item) => (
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
