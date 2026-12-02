import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { getProductsResult } from "@/lib/catalog/service";
import { NEW_YEAR_PATH, ornamentIdForSlug, ornaments } from "@/lib/new-year";
import {
  OBEREG_PATH,
  OBEREG_YEAR,
  parseOberegNumberParam,
  personalYearReadings,
  readingForNumber,
} from "@/lib/obereg";
import {
  isOrderDeadlinePassed,
  ORDER_DEADLINE_LABEL,
} from "@/lib/order-deadline";
import { formatPrice } from "@/lib/products";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { OberegGame, type OberegOrnamentMap } from "./_components/obereg-game";

// Игровая страница — вход рекламного трафика: отдаём из кэша,
// цены и наличие подтягиваются с ревалидацией раз в 5 минут.
export const revalidate = 300;

const OBEREG_TITLE = `Оберег на ${OBEREG_YEAR} год по дате рождения`;
const OBEREG_DESCRIPTION = `Введите дату рождения — и получите подборку из семи новогодних фигурок со смыслом: козу, символ ${OBEREG_YEAR} года Красной Козы, и шесть образов под ваше число. Небьющиеся, изготовим за 2–4 дня.`;

type OberegSearchParams = Record<string, string | string[] | undefined>;

function firstSearchParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function oberegOgImageUrl(number?: number) {
  return `${SITE_URL}/api/og/obereg${number ? `?god=${number}` : ""}`;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<OberegSearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  const sharedNumber = parseOberegNumberParam(
    firstSearchParam(params.god) ?? null,
  );
  const sharedReading = sharedNumber
    ? readingForNumber(sharedNumber)
    : undefined;
  const imageUrl = oberegOgImageUrl(sharedNumber);
  const title = sharedReading
    ? `Число ${sharedNumber} в ${OBEREG_YEAR} году`
    : OBEREG_TITLE;
  const description = sharedReading
    ? `${sharedReading.title}. ${sharedReading.wish}`
    : OBEREG_DESCRIPTION;
  const ogTitle = sharedReading
    ? `${sharedReading.title} — число ${sharedNumber} в ${OBEREG_YEAR} году`
    : `Ваш оберег на ${OBEREG_YEAR} год по дате рождения — Stariva`;
  const imageAlt = sharedReading
    ? `Число ${sharedNumber} в ${OBEREG_YEAR} году — ${sharedReading.title}`
    : `Игра-подборка оберега на ${OBEREG_YEAR} год`;

  return {
    title,
    description,
    keywords: [
      "оберег по дате рождения",
      "символ 2027 года",
      "год козы 2027",
      "красная огненная коза",
      "нумерология 2027",
      "личное число года",
      "число жизненного пути",
      "новогодние обереги",
      "что подарить на 2027 год",
      "небьющиеся ёлочные игрушки",
      "Stariva",
    ],
    alternates: { canonical: `${SITE_URL}${OBEREG_PATH}` },
    openGraph: {
      ...SITE_OPEN_GRAPH,
      title: ogTitle,
      description,
      url: `${SITE_URL}${OBEREG_PATH}${sharedReading ? `?god=${sharedNumber}` : ""}`,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [imageUrl],
    },
  };
}

const OBEREG_FAQ = [
  {
    question: "Как игра подбирает фигурки?",
    answer: `В игру входят день и месяц вашего рождения: их цифры складываются с цифрами ${OBEREG_YEAR} года, и получается число от 1 до 9. У каждого числа своё настроение, и под него мы собрали семь фигурок: козу — символ года — и шесть образов по смыслу. Например, для единицы, года новых путей, — звезду и лошадку.`,
  },
  {
    question: "Почему в каждой подборке есть коза?",
    answer: `Коза — символ ${OBEREG_YEAR} года Красной Козы, поэтому она есть в каждом наборе. Остальные шесть фигурок зависят от вашего числа: две главные ближе всего к нему по смыслу, ещё четыре их дополняют.`,
  },
  {
    question: "Почему именно 7 фигурок?",
    answer:
      "Семь — число набора: ровно столько ячеек в подарочном футляре-шкатулке. И это минимальный заказ: отдельные фигурки мы печатаем в мастерской партиями, меньше семи не выпускаем.",
  },
  {
    question: "Из чего сделаны фигурки?",
    answer:
      "Мы печатаем их в мастерской Stariva на 3D-принтере. Получаются лёгкими и небьющимися: выдержат падение с ветки и не разлетятся на острые осколки. Красно-молочный узор вплавлен в саму форму и не стирается, а матовый рельеф напоминает резную кость и вышивку крестиком.",
  },
  {
    question: "Как быстро я получу заказ?",
    answer:
      "Через 2–4 дня после оплаты набор готов, и мы отправляем его Ozon Доставкой в удобный пункт выдачи. Стоимость и срок доставки видны при оформлении, до оплаты.",
  },
  {
    question: "Можно ли заменить фигурку из подборки?",
    answer:
      "Конечно. Подборка — только повод начать. На следующем шаге можно убрать любую фигурку и добавить другую — в коллекции 16 образов. Единственное условие: в наборе должно остаться не меньше семи.",
  },
  {
    question: "Подойдёт ли набор в подарок?",
    answer:
      "Да. Введите дату рождения того, кому дарите, — и получите подборку под него. Можно добавить подарочный футляр-шкатулку: в нём набор удобно дарить без дополнительной упаковки и хранить игрушки из года в год.",
  },
];

/**
 * FAQ страницы: обещание «успеем к празднику» показываем только до дедлайна,
 * после него строка исчезает из ответа про сроки.
 */
function oberegFaq() {
  if (isOrderDeadlinePassed()) return OBEREG_FAQ;
  return OBEREG_FAQ.map((item) =>
    item.question === "Как быстро я получу заказ?"
      ? {
          ...item,
          answer: `${item.answer} К празднику успеем, если заказать до ${ORDER_DEADLINE_LABEL}.`,
        }
      : item,
  );
}

const GAME_STEPS = [
  {
    num: "01",
    title: "Введите дату рождения",
    text: "День, месяц и год. Ничего больше не нужно: ни имени, ни регистрации.",
  },
  {
    num: "02",
    title: "Получите число года",
    text: `Складываем цифры дня и месяца рождения с цифрами ${OBEREG_YEAR} года — получается число от 1 до 9. У каждого своё настроение.`,
  },
  {
    num: "03",
    title: "Получите подборку",
    text: `Семь фигурок подобраны под настроение вашего числа, коза — в каждом наборе. Состав можно менять: уберите лишнее, добавьте то, что нравится.`,
  },
] as const;

/** Факты о фигурках — те же, что на основном лендинге коллекции. */
const ORNAMENT_BENEFITS = [
  ["Небьющиеся", "Выдерживают падение с ветки и не оставляют острых осколков."],
  ["Подвес в комплекте", "Высота 8–10 см, докупать ничего не нужно."],
  ["Узор не стирается", "Двухцветный рисунок вплавлен в саму форму."],
  ["Успеем к празднику", "Изготовим за 2–4 дня, отправим Ozon Доставкой."],
] as const;

export default async function OberegPage() {
  const result = await getProductsResult();
  const faq = oberegFaq();

  // Статика коллекции плюс живые товары: цена, фото и доступность.
  const ornamentData: OberegOrnamentMap = {};
  for (const product of result.products) {
    const id = ornamentIdForSlug(product.slug);
    if (!id) continue;
    ornamentData[id] = {
      slug: product.slug,
      image: product.images[0] ?? "",
      price: product.price,
      currency: product.currency,
      purchasable:
        product.madeToOrder && product.currency === "RUB" && product.price > 0,
    };
  }

  const purchasablePrices = Object.values(ornamentData)
    .filter(
      (
        item,
      ): item is {
        price: number;
        purchasable: true;
        currency: "RUB";
        slug: string;
        image: string;
      } => Boolean(item?.purchasable && item.price && item.currency === "RUB"),
    )
    .map((item) => item.price);
  const priceLabel = (() => {
    if (purchasablePrices.length === 0) return undefined;
    const min = Math.min(...purchasablePrices);
    const uniform = purchasablePrices.every((price) => price === min);
    return `${uniform ? "по" : "от"} ${formatPrice(min)}`;
  })();

  return (
    <>
      <Header variant="solid" selectedSectionHref={NEW_YEAR_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Новогодние украшения", href: NEW_YEAR_PATH },
          { name: `Оберег на ${OBEREG_YEAR} год`, href: OBEREG_PATH },
        ]}
      />
      <FAQJsonLd items={faq} />
      <main
        id="main-content"
        tabIndex={-1}
        className="ny-page bg-parchment pt-15 text-espresso lg:pt-17"
      >
        {/* Маркер деградированного билд-артефакта: по нему самопрогрев
            ISR-кэша (lib/catalog/warm-cache.ts) видит, что страницу надо
            перегенерировать. В рантайме рендер без базы бросает ошибку,
            поэтому маркер возможен только в запечённой при сборке версии. */}
        {result.status === "unavailable" && (
          <span hidden data-catalog-unavailable="" />
        )}
        {/* ── Первый экран: игра сразу, без скролла ─────────────────── */}
        <section
          className="ob-hero relative overflow-hidden"
          aria-labelledby="obereg-title"
        >
          {/* Парящие фигурки коллекции — чистая атмосфера, без смысловой нагрузки */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden select-none lg:block"
          >
            <span className="ob-float absolute left-[4%] top-[12%] block w-28 opacity-90">
              <Image
                src="/images/new-year/koza.png"
                alt=""
                width={224}
                height={224}
                className="h-auto w-full"
              />
            </span>
            <span
              className="ob-float absolute right-[5%] top-[8%] block w-24 opacity-90"
              style={{ animationDelay: "0.9s" }}
            >
              <Image
                src="/images/new-year/star.png"
                alt=""
                width={192}
                height={192}
                className="h-auto w-full"
              />
            </span>
            <span
              className="ob-float absolute bottom-[8%] left-[7%] block w-20 opacity-80"
              style={{ animationDelay: "1.7s" }}
            >
              <Image
                src="/images/new-year/snowflake.png"
                alt=""
                width={160}
                height={160}
                className="h-auto w-full"
              />
            </span>
            <span
              className="ob-float absolute bottom-[12%] right-[8%] block w-20 opacity-80"
              style={{ animationDelay: "0.5s" }}
            >
              <Image
                src="/images/new-year/bell.png"
                alt=""
                width={160}
                height={160}
                className="h-auto w-full"
              />
            </span>
          </div>

          <div className="relative mx-auto max-w-3xl px-5 pb-16 pt-10 text-center sm:pt-14 lg:pb-20">
            <p className="ny-eyebrow">
              Игра-подборка по дате рождения · {OBEREG_YEAR} год Красной Козы
            </p>
            <h1
              id="obereg-title"
              className="font-serif text-[42px] leading-[1.02] tracking-[-0.03em] text-espresso sm:text-6xl lg:text-7xl"
            >
              Ваш <span className="italic text-(--ny-accent)">оберег</span>
              <br />
              на {OBEREG_YEAR} год
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-taupe sm:text-lg">
              Введите дату рождения — и получите семь фигурок со смыслом: козу,
              символ года, и шесть образов под ваше число.
              {priceLabel
                ? ` Фигурки ${priceLabel} — небьющиеся, с подвесами.`
                : " Небьющиеся, с подвесами."}
            </p>
            <div className="mt-8 sm:mt-10">
              <Suspense
                fallback={
                  <div className="mx-auto min-h-96 w-full max-w-xl rounded-3xl border border-espresso/8 bg-white/90" />
                }
              >
                <OberegGame data={ornamentData} />
              </Suspense>
            </div>
          </div>
        </section>

        {/* ── Как работает игра — прозрачность механики ────────────── */}
        <section className="ny-section" aria-labelledby="how-title">
          <div className="mx-auto max-w-4xl">
            <p className="ny-eyebrow text-center">Три простых шага</p>
            <h2 id="how-title" className="ny-heading text-center">
              Как работает подбор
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
              Это игра, а не гадание: числа ничего не предсказывают, лишь задают
              настроение года. А образы и узоры — из народной традиции:
              деревянная игрушка, домовая резьба, вышивка.{" "}
              <Link
                href="#game"
                className="text-espresso underline underline-offset-4 decoration-espresso/25 transition-colors hover:text-(--ny-accent)"
              >
                Сыграть — займёт полминуты
              </Link>
            </p>
          </div>
        </section>

        {/* ── Все девять чисел — SEO-контент и точки входа по ссылкам ── */}
        <section
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="numbers-title"
        >
          <div className="mx-auto max-w-5xl">
            <p className="ny-eyebrow text-center">Девять чисел года</p>
            <h2 id="numbers-title" className="ny-heading text-center">
              Что значит каждое число в {OBEREG_YEAR} году
            </h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {personalYearReadings.map((reading) => (
                <article
                  key={reading.number}
                  id={`chislo-${reading.number}`}
                  className="relative scroll-mt-24 rounded-2xl border border-espresso/8 bg-white p-6 transition-colors hover:border-(--ny-accent)/30"
                >
                  <div className="flex items-baseline gap-3">
                    <span className="font-serif text-4xl text-(--ny-accent)">
                      {reading.number}
                    </span>
                    <h3 className="font-medium leading-snug text-espresso">
                      {reading.title}
                    </h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-taupe">
                    {reading.text}
                  </p>
                  <p className="mt-3 text-[13px] leading-snug text-espresso/80">
                    Главные обереги:{" "}
                    {reading.mainIds
                      .map(
                        (id) =>
                          ornaments.find((ornament) => ornament.id === id)
                            ?.name,
                      )
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="mt-3 border-t border-espresso/8 pt-3 text-[13px] italic leading-snug text-espresso/80">
                    {reading.wish}
                  </p>
                  <TrackedLink
                    href={`${OBEREG_PATH}?god=${reading.number}#game`}
                    goal="obereg_number_card"
                    goalParams={{ number: reading.number }}
                    className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 after:absolute after:inset-0 after:rounded-2xl hover:decoration-(--ny-accent)"
                  >
                    Смотреть подборку числа {reading.number} →
                  </TrackedLink>
                </article>
              ))}
            </div>
            <p className="mx-auto mt-8 max-w-2xl text-center text-sm leading-relaxed text-taupe">
              В любом наборе есть коза — символ {OBEREG_YEAR} года Красной Козы.
              Остальные фигурки меняются от числа к числу, а она остаётся.
            </p>
          </div>
        </section>

        {/* ── О коллекции — переход на основной лендинг ────────────── */}
        <section className="ny-section" aria-labelledby="collection-title">
          <div className="mx-auto grid max-w-4xl items-center gap-8 lg:grid-cols-2">
            <div>
              <p className="ny-eyebrow">Коллекция «Русская сказка»</p>
              <h2 id="collection-title" className="ny-heading">
                Небьющиеся украшения со смыслом
              </h2>
              <p className="mt-5 leading-relaxed text-taupe">
                Фигурки делают в мастерской Stariva на 3D-принтере: они лёгкие и
                матовые, с тонким рельефом — как резная кость или вышивка
                крестиком.
              </p>
              <ul className="mt-6 grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {ORNAMENT_BENEFITS.map(([title, text]) => (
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
              <p className="mt-6 leading-relaxed text-taupe">
                Каждый образ — из народной традиции, и у каждого свой смысл:
                баранка — к изобилию и гостеприимству, самовар — к душевным
                беседам, резной наличник — к теплу домашнего очага. В коллекции
                16 фигурок, три готовых набора и подарочные футляры-шкатулки —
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
                    goal="obereg_collection"
                    beforeLeave
                  >
                    Смотреть всю коллекцию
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
                    goal="obereg_collection_configurator"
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
                alt="Коллекция новогодних фигурок-оберегов «Русская сказка» на еловых ветвях"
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
              Об игре и украшениях
            </h2>
            <div className="space-y-3">
              {faq.map((item) => (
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
