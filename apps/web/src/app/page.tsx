import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdventTeaser } from "@/components/stariva/advent-teaser";
import { ContactMasterButton } from "@/components/stariva/contact-master";
import { CustomOrder } from "@/components/stariva/custom-order";
import { ElkaTeaser } from "@/components/stariva/elka-teaser";
import { FittingSketches } from "@/components/stariva/fitting-sketches";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { Hero } from "@/components/stariva/hero";
import { HomeOrderProvider } from "@/components/stariva/home-order-context";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { MobileStickyBar } from "@/components/stariva/mobile-sticky-bar";
import { NewYearTeaser } from "@/components/stariva/new-year-teaser";
import { PhotoshootsTeaser } from "@/components/stariva/photoshoots-teaser";
import { Process } from "@/components/stariva/process";
import { ProductCardImages } from "@/components/stariva/product-card-images";
import { Reviews } from "@/components/stariva/reviews";
import {
  WorkshopsStrip,
  WorkshopsTeaser,
} from "@/components/stariva/workshops-teaser";
import { getFeaturedProducts } from "@/lib/catalog/service";
import type { Product } from "@/lib/catalog/types";
import { getHomeCopy } from "@/lib/home-portfolio";
import { formatPrice, productHref } from "@/lib/products";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Одежда макраме по вашим меркам — ручная работа | Stariva",
  description:
    "Платья, топы и туники макраме ручной работы по вашим меркам. Выберите образ — цвет, плетение, стоимость и срок обсудим с Ольгой.",
  alternates: {
    canonical: SITE_URL,
    types: {
      "text/markdown": [
        { url: `${SITE_URL}/index.md`, title: "Stariva — Markdown-версия" },
      ],
    },
  },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    title: "Stariva — сплетено для вас",
    description:
      "Одежда макраме по вашим меркам. Вы выбираете образ — Ольга плетёт его вручную.",
    url: SITE_URL,
    images: [
      {
        url: "https://cdn.stariva.ru/site/images/home/hero-fashion-macrame-v4.webp",
        width: 1671,
        height: 941,
        alt: "Stariva — одежда макраме по вашим меркам",
      },
    ],
  },
};
const homeFaq = [
  {
    question: "Можно заказать по своим размерам или фото?",
    answer:
      "Да. Пришлите фото, размеры или описание идеи. Мастер обсудит с вами конструкцию, материал и цвет, после чего согласует стоимость и срок.",
  },
  {
    question: "Я не знаю, как снять мерки. Что делать?",
    answer:
      "Просто опишите задачу в заявке и напишите, что размеры пока не знаете. Для абажура обычно нужны диаметр и высота, для одежды — мерки и желаемая длина. Мастер подскажет, что измерить для вашего изделия.",
  },
  {
    question: "Сколько стоит индивидуальный заказ?",
    answer:
      "Цена зависит от модели, размера, материала и сложности плетения. Точную стоимость мастер называет после обсуждения идеи. Отправить заявку можно без оплаты.",
  },
  {
    question: "Когда будет готово изделие?",
    answer:
      "Срок изготовления согласуем до оплаты: он зависит от размера, сложности и текущей загрузки. Срок доставки обсудим отдельно. Если изделие нужно к определённой дате, укажите её в заявке.",
  },
  {
    question: "Как проходит оплата и доставка?",
    answer:
      "Сначала согласуем параметры, цену, срок изготовления и доставку. После этого мастер сообщит способ оплаты. Доставка по России и самовывоз по договорённости — условия уточним до оплаты. Подробности доступны в договоре оферты.",
  },
  {
    question: "Из чего сделаны изделия?",
    answer:
      "Материал зависит от модели: Ольга плетёт из хлопкового и других видов шнура. Состав указан в карточке изделия. Для индивидуального заказа материал, фактуру и оттенок согласуем с вами заранее.",
  },
];

function Examples({ products }: { products: Product[] }) {
  return (
    <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
      {products.map((product) => {
        const href = productHref(product);
        const copy = getHomeCopy(product);
        return (
          <article
            key={product.id}
            className="group overflow-hidden rounded-2xl border border-espresso/10 bg-parchment"
          >
            <Link
              href={href}
              className="block relative aspect-[3/4] overflow-hidden bg-white"
            >
              <ProductCardImages
                images={product.images}
                alt={product.name}
                sizes="(max-width: 768px) 100vw, 33vw"
              />
            </Link>
            <div className="p-5 lg:p-6">
              <h3 className="font-serif text-2xl text-espresso">
                {copy.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-espresso/75">
                {copy.details}
              </p>
              <div className="mt-4 min-h-14 text-sm text-taupe">
                <p className="text-espresso font-medium">
                  Модель в каталоге —{" "}
                  {formatPrice(product.price, product.currency)}
                </p>
                <p className="mt-1 text-xs">Ваш размер рассчитаем отдельно.</p>
              </div>
              <Link
                href={href}
                className="inline-block mt-3 text-sm text-espresso underline underline-offset-4"
              >
                Рассмотреть модель ↗
              </Link>
            </div>
          </article>
        );
      })}
    </div>
  );
}
function ExamplesSkeleton() {
  return (
    <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="aspect-[3/4] rounded-2xl bg-sand animate-pulse"
        />
      ))}
    </div>
  );
}
async function LiveExamples() {
  return <Examples products={await getFeaturedProducts()} />;
}

export default function Page() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="bg-parchment text-espresso pb-20 lg:pb-0"
    >
      <BreadcrumbJsonLd items={[{ name: "Главная", href: "/" }]} />
      <Header variant="solid" />
      <HomeOrderProvider>
        <Hero announcement={<WorkshopsStrip />} />
        <Suspense fallback={null}>
          <WorkshopsTeaser />
        </Suspense>
        <AdventTeaser />
        <NewYearTeaser />
        <section id="examples" className="scroll-mt-24 py-14 lg:py-24">
          <div className="max-w-[1400px] mx-auto px-5 lg:px-10">
            <p className="label-caps text-terracotta mb-4">Примеры работ</p>
            <div className="flex flex-wrap justify-between items-end gap-5 mb-8">
              <div>
                <h2 className="font-serif text-4xl lg:text-5xl leading-tight">
                  Начните с того,
                  <br />
                  <span className="italic">что вам близко</span>
                </h2>
                <p className="mt-4 max-w-xl text-espresso/70 leading-relaxed">
                  Модели из каталога Stariva. Выберите основу — размер, цвет и
                  детали обсудим для вашего заказа.
                </p>
              </div>
              <Link
                href="/catalog"
                className="py-2 text-sm underline underline-offset-4"
              >
                Весь каталог ↗
              </Link>
            </div>
            <Suspense fallback={<ExamplesSkeleton />}>
              <LiveExamples />
            </Suspense>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-sand p-5 lg:p-6">
              <p className="text-sm text-espresso/80">
                Есть своя идея? Пришлите фото или расскажите о ней.
              </p>
              <Link
                href="#order"
                data-location="examples"
                className="rounded-full bg-espresso text-parchment px-6 py-3 text-sm"
              >
                Обсудить мой заказ ↗
              </Link>
            </div>
          </div>
        </section>
        <ElkaTeaser />
        <Process />
        <PhotoshootsTeaser />
        <section className="bg-sand py-12 lg:py-16">
          <div className="max-w-[1400px] mx-auto px-5 lg:px-10 grid md:grid-cols-2 gap-6 lg:gap-16">
            <div>
              <p className="label-caps text-terracotta mb-3">Ваш мастер</p>
              <h2 className="font-serif text-3xl lg:text-4xl">
                Ольга Карпычева
              </h2>
            </div>
            <div>
              <p className="text-espresso/75 leading-relaxed">
                За Stariva стоит мастер, с которым можно обсудить вашу идею
                напрямую. Ольга поможет выбрать размер, материал и детали, чтобы
                изделие подходило именно вам.
              </p>
              <div className="mt-5 flex flex-wrap gap-5 text-sm">
                <Link href="/about" className="underline underline-offset-4">
                  Обо мне
                </Link>
                <ContactMasterButton
                  source="home_master"
                  className="underline underline-offset-4"
                >
                  Написать мастеру ↗
                </ContactMasterButton>
              </div>
            </div>
          </div>
        </section>
        <Suspense fallback={null}>
          <Reviews verifiedOnly />
        </Suspense>
        <FAQJsonLd items={homeFaq} />
        <section className="py-14 lg:py-20">
          <div className="max-w-3xl mx-auto px-5">
            <h2 className="font-serif text-3xl lg:text-4xl mb-8">
              До первого заказа
            </h2>
            <div className="space-y-3">
              {homeFaq.map((item) => (
                <details
                  key={item.question}
                  className="rounded-xl border border-espresso/15"
                >
                  <summary className="cursor-pointer px-5 py-5 text-base text-espresso">
                    {item.question}
                  </summary>
                  <p className="px-5 pb-5 text-sm leading-relaxed text-espresso/75">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
            <p className="mt-5 text-sm text-taupe">
              Подробные условия — в{" "}
              <Link href="/offer" className="underline underline-offset-4">
                договоре оферты
              </Link>
              .
            </p>
          </div>
        </section>
        <FittingSketches />
        <CustomOrder />
      </HomeOrderProvider>
      <section className="border-t border-espresso/10 py-10 lg:py-14">
        <div className="max-w-[1400px] mx-auto px-5 lg:px-10 grid sm:grid-cols-3 gap-6">
          {[
            {
              href: "/catalog",
              title: "Весь каталог",
              text: "Одежда, абажуры, сумки и декор.",
            },
            {
              href: "/workshops",
              title: "Научиться плести",
              text: "Видео-мастер-классы в вашем темпе.",
            },
            {
              href: "/b2b",
              title: "Для бизнеса",
              text: "Изделия для кафе, отелей и других пространств.",
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-xl border border-espresso/10 p-5 hover:bg-sand transition-colors"
            >
              <h2 className="font-serif text-2xl">{item.title} ↗</h2>
              <p className="mt-2 text-sm text-taupe">{item.text}</p>
            </Link>
          ))}
        </div>
      </section>
      <Footer />
      <MobileStickyBar />
    </main>
  );
}
