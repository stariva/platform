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
import {
  GIFT_BUDGETS,
  GIFT_PICKER_PATH,
  GIFT_RECIPIENTS,
  GIFT_WISHES,
  giftPickTitle,
  parseGiftAnswersParam,
} from "@/lib/gift-picker";
import {
  NEW_YEAR_PATH,
  ornamentIdForSlug,
  ornamentSets,
  ornaments,
  pluralFigurines,
} from "@/lib/new-year";
import { OBEREG_YEAR } from "@/lib/obereg";
import {
  isOrderDeadlinePassed,
  ORDER_DEADLINE_LABEL,
} from "@/lib/order-deadline";
import { formatPrice, productHref } from "@/lib/products";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import {
  type GiftOrnamentMap,
  GiftPicker,
  type GiftSetMap,
} from "./_components/gift-picker";

// Подбор подарка — вход рекламного трафика: отдаём из кэша,
// цены и наличие подтягиваются с ревалидацией раз в 5 минут.
export const revalidate = 300;

const GIFT_TITLE = "Кому какой оберег: подбор новогоднего подарка";
const GIFT_DESCRIPTION =
  "Три вопроса — кому дарите, что пожелать и какой бюджет — и готовая рекомендация: набор оберегов «Русская сказка», «Зимний уют» или персональная семёрка фигурок со смыслом. Небьющиеся, изготовим за 2–4 дня.";

type GiftSearchParams = Record<string, string | string[] | undefined>;

function firstSearchParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

const giftOgImageUrl = `${SITE_URL}/api/og/komu-obereg`;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<GiftSearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  const shared = parseGiftAnswersParam(firstSearchParam(params.k) ?? null);
  const title = shared ? giftPickTitle(shared) : GIFT_TITLE;
  const description = shared
    ? `Подборка оберега ${title.toLowerCase()}: соберите такой же подарок или ответьте на три вопроса сами.`
    : GIFT_DESCRIPTION;
  const ogTitle = shared
    ? `${title} — оберег в подарок от Stariva`
    : "Кому какой оберег — подбор подарка за три вопроса — Stariva";

  return {
    title,
    description,
    keywords: [
      "что подарить на новый год",
      "оберег в подарок",
      "подарок маме на новый год",
      "подарок коллеге на новый год",
      "подарок семье на новый год",
      "оберег на достаток",
      "оберег для дома",
      "небьющиеся ёлочные игрушки",
      "набор оберегов",
      "Stariva",
    ],
    alternates: { canonical: `${SITE_URL}${GIFT_PICKER_PATH}` },
    openGraph: {
      ...SITE_OPEN_GRAPH,
      title: ogTitle,
      description,
      url: `${SITE_URL}${GIFT_PICKER_PATH}`,
      images: [
        {
          url: giftOgImageUrl,
          width: 1200,
          height: 630,
          alt: "Подбор подарка-оберега за три вопроса",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [giftOgImageUrl],
    },
  };
}

const GIFT_FAQ = [
  {
    question: "Как подбор выбирает набор?",
    answer:
      "По первым двум ответам мы собираем семёрку фигурок со смыслом: например, маме с пожеланием уюта — домик, резной наличник, самовар и варежку. Бюджет решает форму подарка: скромный — та же семёрка поштучно, средний — готовый набор из семи образов, торжественный — большой набор на 10–14 фигурок.",
  },
  {
    question: "Что такое семёрка?",
    answer:
      "Семь фигурок-оберегов, собранных под ваши ответы. Семь — минимальный заказ отдельных фигурок: мы печатаем их в мастерской партиями. Ровно семь ячеек и в стандартном подарочном футляре-шкатулке — набор входит в него без пустых мест.",
  },
  {
    question: "Из чего сделаны фигурки?",
    answer:
      "Мы печатаем их в мастерской Stariva на 3D-принтере. Получаются лёгкими и небьющимися: выдержат падение с ветки и не разлетятся на острые осколки. Узор вплавлен в саму форму и не стирается, а матовый рельеф напоминает резную кость и вышивку крестиком.",
  },
  {
    question: "Как быстро я получу заказ?",
    answer:
      "Через 2–4 дня после оплаты подарок готов, и мы отправляем его Ozon Доставкой в удобный пункт выдачи. Стоимость и срок доставки видны при оформлении, до оплаты.",
  },
  {
    question: "Можно ли изменить состав подборки?",
    answer: `Конечно. Подбор — только повод начать. На следующем шаге можно убрать любую фигурку и добавить другую — в коллекции ${ornaments.length} образов. Единственное условие: в наборе должно остаться не меньше семи.`,
  },
];

/** FAQ страницы: обещание «успеем к празднику» показываем только до дедлайна. */
function giftFaq() {
  if (isOrderDeadlinePassed()) return GIFT_FAQ;
  return GIFT_FAQ.map((item) =>
    item.question === "Как быстро я получу заказ?"
      ? {
          ...item,
          answer: `${item.answer} К празднику успеем, если заказать до ${ORDER_DEADLINE_LABEL}.`,
        }
      : item,
  );
}

const QUIZ_STEPS = [
  {
    num: "01",
    title: "Кому дарите",
    text: "Маме или близкому человеку, паре или семье, коллеге или партнёру — у каждого свой тон подарка.",
  },
  {
    num: "02",
    title: "Что пожелать",
    text: "Достатка и удачи, любви и тепла или уюта и защиты дома — пожелание собирает образы в семёрку.",
  },
  {
    num: "03",
    title: "Какой бюджет",
    text: "Скромный — семёрка поштучно, средний — готовый набор, торжественный — большое собрание оберегов.",
  },
] as const;

/** Факты о фигурках — те же, что на основном лендинге коллекции. */
const ORNAMENT_BENEFITS = [
  ["Небьющиеся", "Выдерживают падение с ветки и не оставляют острых осколков."],
  ["Подвес в комплекте", "Высота 8–10 см, докупать ничего не нужно."],
  ["Узор не стирается", "Двухцветный рисунок вплавлен в саму форму."],
  ["Успеем к празднику", "Изготовим за 2–4 дня, отправим Ozon Доставкой."],
] as const;

export default async function GiftPickerPage() {
  const result = await getProductsResult();
  const faq = giftFaq();

  // Статика коллекции плюс живые товары: цена, фото и доступность.
  const ornamentData: GiftOrnamentMap = {};
  const setData: GiftSetMap = {};
  for (const product of result.products) {
    const ornamentId = ornamentIdForSlug(product.slug);
    if (ornamentId) {
      ornamentData[ornamentId] = {
        slug: product.slug,
        image: product.images[0] ?? "",
        price: product.price,
        currency: product.currency,
        purchasable:
          product.madeToOrder &&
          product.currency === "RUB" &&
          product.price > 0,
      };
      continue;
    }
    if (ornamentSets.some((set) => set.slug === product.slug)) {
      setData[product.slug] = {
        slug: product.slug,
        image: product.images[0] ?? "",
        price: product.price,
        currency: product.currency,
        purchasable:
          product.madeToOrder &&
          product.currency === "RUB" &&
          product.price > 0,
        href: productHref(product),
      };
    }
  }

  const purchasablePrices = Object.values(ornamentData)
    .filter(
      (item) => item?.purchasable && item.price && item.currency === "RUB",
    )
    .map((item) => item.price as number);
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
          { name: "Кому какой оберег", href: GIFT_PICKER_PATH },
        ]}
      />
      <FAQJsonLd items={faq} />
      <main
        id="main-content"
        tabIndex={-1}
        className="ny-page bg-parchment pt-15 text-espresso lg:pt-17"
      >
        {/* ── Первый экран: подбор сразу, без скролла ──────────────── */}
        <section
          className="ob-hero relative overflow-hidden"
          aria-labelledby="gift-title"
        >
          {/* Парящие фигурки коллекции — чистая атмосфера, без смысловой нагрузки */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden select-none lg:block"
          >
            <span className="ob-float absolute left-[4%] top-[12%] block w-28 opacity-90">
              <Image
                src="/images/new-year/matryoshka.png"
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
                src="/images/new-year/house.png"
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
                src="/images/new-year/varezhka.png"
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
                src="/images/new-year/petukh.png"
                alt=""
                width={160}
                height={160}
                className="h-auto w-full"
              />
            </span>
          </div>

          <div className="relative mx-auto max-w-3xl px-5 pb-16 pt-10 text-center sm:pt-14 lg:pb-20">
            <p className="ny-eyebrow">Подбор подарка · три вопроса</p>
            <h1
              id="gift-title"
              className="font-serif text-[42px] leading-[1.02] tracking-[-0.03em] text-espresso sm:text-6xl lg:text-7xl"
            >
              Кому какой{" "}
              <span className="italic text-(--ny-accent)">оберег</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-taupe sm:text-lg">
              Ответьте на три вопроса — кому дарите, что пожелать и какой бюджет
              — и получите готовую рекомендацию: набор оберегов или персональную
              семёрку со смыслом.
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
                <GiftPicker ornaments={ornamentData} sets={setData} />
              </Suspense>
            </div>
          </div>
        </section>

        {/* ── Как работает подбор ──────────────────────────────────── */}
        <section className="ny-section" aria-labelledby="how-title">
          <div className="mx-auto max-w-4xl">
            <p className="ny-eyebrow text-center">Три простых вопроса</p>
            <h2 id="how-title" className="ny-heading text-center">
              Как работает подбор
            </h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-3 sm:gap-6">
              {QUIZ_STEPS.map((step) => (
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
              Это не гадание, а честный подбор: каждый образ коллекции несёт
              своё пожелание из народной традиции, а бюджет решает — поштучная
              семёрка или готовый набор.{" "}
              <Link
                href="#game"
                className="text-espresso underline underline-offset-4 decoration-espresso/25 transition-colors hover:text-(--ny-accent)"
              >
                Подобрать — займёт полминуты
              </Link>
            </p>
          </div>
        </section>

        {/* ── Варианты ответов — SEO-контент и точки входа ──────────── */}
        <section
          className="ny-section bg-(--ny-paper)"
          aria-labelledby="options-title"
        >
          <div className="mx-auto max-w-5xl">
            <p className="ny-eyebrow text-center">
              Из чего складывается подбор
            </p>
            <h2 id="options-title" className="ny-heading text-center">
              Три вопроса — и готовый подарок
            </h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-espresso/8 bg-white p-6">
                <h3 className="font-medium text-espresso">Кому дарите</h3>
                <ul className="mt-4 space-y-3">
                  {GIFT_RECIPIENTS.map((item) => (
                    <li key={item.id}>
                      <p className="text-sm font-medium text-espresso">
                        {item.label}
                      </p>
                      <p className="text-[13px] leading-snug text-taupe">
                        {item.hint}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-espresso/8 bg-white p-6">
                <h3 className="font-medium text-espresso">Что пожелать</h3>
                <ul className="mt-4 space-y-3">
                  {GIFT_WISHES.map((item) => (
                    <li key={item.id}>
                      <p className="text-sm font-medium text-espresso">
                        {item.label}
                      </p>
                      <p className="text-[13px] leading-snug text-taupe">
                        {item.hint}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-espresso/8 bg-white p-6">
                <h3 className="font-medium text-espresso">Какой бюджет</h3>
                <ul className="mt-4 space-y-3">
                  {GIFT_BUDGETS.map((item) => (
                    <li key={item.id}>
                      <p className="text-sm font-medium text-espresso">
                        {item.label}
                      </p>
                      <p className="text-[13px] leading-snug text-taupe">
                        {item.hint}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="mx-auto mt-8 max-w-2xl text-center text-sm leading-relaxed text-taupe">
              В каждой семёрке есть коза — символ {OBEREG_YEAR} года, и шесть
              образов под ваши ответы: всего в коллекции {ornaments.length}{" "}
              {pluralFigurines(ornaments.length)} с народными узорами.
            </p>
          </div>
        </section>

        {/* ── О коллекции — переход на основной лендинг ────────────── */}
        <section className="ny-section" aria-labelledby="collection-title">
          <div className="mx-auto grid max-w-4xl items-center gap-8 lg:grid-cols-2">
            <div>
              <p className="ny-eyebrow">Коллекция «Русская сказка»</p>
              <h2 id="collection-title" className="ny-heading">
                Подарок, который не разобьётся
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
                беседам, резной наличник — к теплу домашнего очага. В коллекции{" "}
                {ornaments.length} {pluralFigurines(ornaments.length)}, три
                готовых набора и подарочные футляры-шкатулки.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button
                  asChild
                  size="lg"
                  className="min-h-12 rounded-2xl bg-(--ny-accent) text-white hover:bg-(--ny-deep)"
                >
                  <TrackedLink
                    href={NEW_YEAR_PATH}
                    goal="gift_collection"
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
                    goal="gift_collection_configurator"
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
              О подборе и подарках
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
