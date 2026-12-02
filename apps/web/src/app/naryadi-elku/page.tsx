import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { getProductsResult } from "@/lib/catalog/service";
import {
  NEW_YEAR_MATERIAL_COPY,
  NEW_YEAR_PATH,
  ornamentIdForSlug,
  ornaments,
  pluralOrnaments,
} from "@/lib/new-year";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { parseTreeParam, TREE_GAME_PATH, treeWish } from "@/lib/tree-dressing";
import { TreeGame, type TreeOrnamentMap } from "./_components/tree-game";

// Игровая страница — вход сезонного трафика: отдаём из кэша,
// цены и наличие подтягиваются с ревалидацией раз в 5 минут.
export const revalidate = 300;

const TREE_TITLE = "Наряди свою ёлку — игра со смыслом";
const TREE_DESCRIPTION =
  "Уютная новогодняя игра: повесьте на виртуальную ель фигурки-обереги из коллекции «Русская сказка», узнайте их смыслы в народной традиции и получите пожелание на год. Готовым нарядом можно поделиться открыткой и заказать одним набором.";

type TreeSearchParams = Record<string, string | string[] | undefined>;

function firstSearchParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function treeOgImageUrl(treeParam: string | null) {
  return `${SITE_URL}/api/og/elka${treeParam ? `?tree=${encodeURIComponent(treeParam)}` : ""}`;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<TreeSearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  const treeParam = firstSearchParam(params.tree) ?? null;
  const sharedPlacements = parseTreeParam(treeParam);
  const shared = sharedPlacements.length > 0;
  const imageUrl = treeOgImageUrl(shared ? treeParam : null);
  const wish = shared ? treeWish(sharedPlacements.map((p) => p.id)) : undefined;

  const title = shared ? "Моя ёлка — открытка со смыслом" : TREE_TITLE;
  const description = shared && wish ? wish : TREE_DESCRIPTION;
  const ogTitle = shared
    ? "Моя ёлка — нарядная открытка с пожеланием на год"
    : "Наряди свою ёлку — новогодняя игра Stariva";

  return {
    title,
    description,
    keywords: [
      "наряди ёлку",
      "новогодняя игра",
      "ёлочные игрушки со смыслом",
      "новогодние обереги",
      "виртуальная ёлка",
      "новогодняя открытка",
      "пожелание на новый год",
      "небьющиеся ёлочные игрушки",
      "русская сказка",
      "Stariva",
    ],
    alternates: { canonical: `${SITE_URL}${TREE_GAME_PATH}` },
    openGraph: {
      ...SITE_OPEN_GRAPH,
      title: ogTitle,
      description,
      url: `${SITE_URL}${TREE_GAME_PATH}${shared && treeParam ? `?tree=${encodeURIComponent(treeParam)}` : ""}`,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: shared
            ? "Наряженная фигурками-оберегами ёлка с пожеланием на год"
            : "Игра «Наряди свою ёлку» — виртуальная ель с фигурками коллекции",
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

const GAME_STEPS = [
  {
    num: "01",
    title: "Зажгите гирлянду",
    text: "Перед вами лесная ель в зимнем полушубке — огоньки зажигаются одним касанием.",
  },
  {
    num: "02",
    title: "Вешайте фигурки со смыслом",
    text: "Потяните игрушку из лавки на ветку или просто нажмите. Ель поворачивается вокруг себя — фигурки можно вешать со всех сторон. Каждый образ — народный оберег с тёплым пожеланием.",
  },
  {
    num: "03",
    title: "Получите пожелание на год",
    text: "Ёлка сложит смыслы выбранных фигурок в одно пожелание — его можно отправить близким открыткой.",
  },
] as const;

function treeFaq() {
  return [
    {
      question: "Что это за игра?",
      answer:
        "«Наряди свою ёлку» — уютная новогодняя игра на сайте Stariva. Вы украшаете виртуальную ель фигурками из коллекции «Русская сказка»: лошадкой, петухом, самоваром, варежкой и другими народными образами. У каждой фигурки есть смысл-оберег, а вместе они складываются в пожелание на грядущий год.",
    },
    {
      question: "Можно ли поделиться своей ёлкой?",
      answer:
        "Да. Когда наряд готов, нажмите «Поделиться ёлкой» — ссылка откроет именно вашу композицию с красивой открыткой-превью «Моя ёлка» в мессенджерах и соцсетях. Тот, кому вы её отправили, увидит ваше пожелание и сможет нарядить свою.",
    },
    {
      question: "Как заказать украшения с виртуальной ёлки?",
      answer:
        "Кнопка «Заказать такой набор» переносит весь наряд в конфигуратор коллекции — собирать его заново не нужно. Там можно добавить подарочный футляр-шкатулку, изменить состав и оформить заказ. Фигурки печатаются в мастерской за 2–4 дня, доставка — в пункт выдачи Ozon.",
    },
    {
      question: "Из чего сделаны настоящие фигурки?",
      answer: `Фигурки создаются в мастерской Stariva методом 3D-печати: они лёгкие и небьющиеся, а двухцветный красно-молочный узор вплавлен в саму форму и не стирается. ${NEW_YEAR_MATERIAL_COPY}`,
    },
    {
      question: "Почему у каждой фигурки есть смысл?",
      answer: `В русской традиции ёлочные украшения всегда были не просто красивыми: петух оберегал дом и сулил достаток, лошадка — удачу в пути, баранка — изобилие. Коллекция «Русская сказка» продолжает этот обычай: ${ornaments.length} ${pluralOrnaments(ornaments.length)}, и у каждого — своё пожелание.`,
    },
  ];
}

export default async function TreeGamePage() {
  const result = await getProductsResult();

  // Статика коллекции плюс живые товары: цена и доступность.
  const ornamentData: TreeOrnamentMap = {};
  for (const product of result.products) {
    const id = ornamentIdForSlug(product.slug);
    if (!id) continue;
    ornamentData[id] = {
      slug: product.slug,
      price: product.price,
      purchasable:
        product.madeToOrder && product.currency === "RUB" && product.price > 0,
    };
  }

  const faq = treeFaq();

  return (
    <>
      <Header variant="solid" selectedSectionHref={NEW_YEAR_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Новогодние украшения", href: NEW_YEAR_PATH },
          { name: "Наряди свою ёлку", href: TREE_GAME_PATH },
        ]}
      />
      <FAQJsonLd items={faq} />
      <main
        id="main-content"
        tabIndex={-1}
        className="ny-page bg-[#0a140e] text-espresso"
      >
        {/* Маркер деградированного билд-артефакта: по нему самопрогрев
            ISR-кэша (lib/catalog/warm-cache.ts) видит, что страницу надо
            перегенерировать. В рантайме рендер без базы бросает ошибку,
            поэтому маркер возможен только в запечённой при сборке версии. */}
        {result.status === "unavailable" && (
          <span hidden data-catalog-unavailable="" />
        )}
        {/* ── Игра: ночная лесная сцена во весь экран ──────────────── */}
        <section
          aria-label="Игра «Наряди свою ёлку»"
          className="pt-15 lg:pt-17"
        >
          <Suspense fallback={<div className="min-h-[92svh]" />}>
            <TreeGame data={ornamentData} />
          </Suspense>
        </section>

        {/* ── Как это работает ─────────────────────────────────────── */}
        <section className="bg-parchment" aria-labelledby="tree-how">
          <div className="ny-section">
            <p className="ny-eyebrow">Как это работает</p>
            <h2 id="tree-how" className="ny-heading">
              Три шага к своей ёлке
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {GAME_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-2xl border border-espresso/8 bg-white p-6"
                >
                  <span className="font-serif text-2xl text-(--ny-accent)">
                    {step.num}
                  </span>
                  <h3 className="mt-3 font-serif text-xl text-espresso">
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

        {/* ── О коллекции ──────────────────────────────────────────── */}
        <section
          className="bg-parchment pb-4"
          aria-labelledby="tree-collection"
        >
          <div className="ny-section grid items-center gap-8 lg:grid-cols-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-(--ny-paper)">
              <Image
                src="/images/new-year/examples-tree.webp"
                alt="Красно-молочные новогодние фигурки с народными узорами на ёлке"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
            <div>
              <p className="ny-eyebrow">Коллекция «Русская сказка»</p>
              <h2 id="tree-collection" className="ny-heading">
                Игрушки из игры — настоящие
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-taupe">
                Каждая фигурка, которую вы повесили на виртуальную ель,
                существует в мастерской Stariva: её напечатают специально для
                вашего заказа за 2–4 дня. {NEW_YEAR_MATERIAL_COPY}
              </p>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-taupe">
                В коллекции {ornaments.length}{" "}
                {pluralOrnaments(ornaments.length)} — от петуха, хранителя
                достатка, до варежки с пожеланием бережного тепла.
              </p>
              <Link
                href={NEW_YEAR_PATH}
                className="mt-6 inline-flex min-h-12 items-center rounded-2xl bg-(--ny-accent) px-6 text-base text-white transition-colors hover:bg-(--ny-deep)"
              >
                Смотреть всю коллекцию
              </Link>
            </div>
          </div>
        </section>

        {/* ── Вопросы ──────────────────────────────────────────────── */}
        <section className="bg-parchment" aria-labelledby="tree-faq">
          <div className="ny-section max-w-3xl">
            <p className="ny-eyebrow">Вопросы</p>
            <h2 id="tree-faq" className="ny-heading">
              Об игре и украшениях
            </h2>
            <div className="mt-8 space-y-3">
              {faq.map((item) => (
                <details
                  key={item.question}
                  className="group rounded-2xl border border-espresso/8 bg-white px-5 py-4"
                >
                  <summary className="cursor-pointer list-none font-medium text-espresso marker:hidden">
                    {item.question}
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-taupe">
                    {item.answer}
                  </p>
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
