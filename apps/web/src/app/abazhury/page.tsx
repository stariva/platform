import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, ItemListJsonLd } from "@/components/stariva/json-ld";
import { getProductsByCategory } from "@/lib/catalog/service";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { absoluteImageUrl } from "@/lib/workshops-data";
import CategoryFilters from "../catalog/[category]/category-filters";

export const dynamic = "force-dynamic";

const heroImage = {
  src: "https://cdn.stariva.ru/site/images/catalog/hero-lampshades-editorial.webp",
  alt: "Купольный абажур в технике макраме из хлопкового шнура в интерьере при дневном свете",
  width: 2172,
  height: 724,
};

export const metadata: Metadata = {
  title: "Абажуры макраме ручной работы — выбрать и купить",
  description:
    "Абажуры Stariva: фотографии, размеры и цены. Выберите модель для дома или кафе, уточните комплектацию и оформите заказ на сайте.",
  alternates: { canonical: `${SITE_URL}/abazhury` },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    title: "Абажуры макраме Stariva",
    url: `${SITE_URL}/abazhury`,
    description:
      "Ручное плетение для вашего интерьера. Модели, размеры и цены в каталоге.",
    images: [
      {
        url: absoluteImageUrl(SITE_URL, heroImage.src),
        width: heroImage.width,
        height: heroImage.height,
        alt: heroImage.alt,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [absoluteImageUrl(SITE_URL, heroImage.src)],
  },
};

/** Показывает абажуры из категории интерьера и рекомендации по выбору. */
export default async function LampshadesPage() {
  const products = (await getProductsByCategory("interior")).filter(
    (p) => p.subcategory === "lampshades",
  );
  return (
    <>
      <Header variant="solid" />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Каталог", href: "/catalog" },
          { name: "Абажуры", href: "/abazhury" },
        ]}
      />
      <ItemListJsonLd
        name="Абажуры макраме"
        url="/abazhury"
        items={products.map((p) => ({
          name: p.name,
          url: `/catalog/interior/${p.slug}`,
          image: p.images[0],
        }))}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="bg-parchment text-espresso pt-[60px] lg:pt-[68px]"
      >
        <section className="relative overflow-hidden bg-espresso">
          <div className="absolute inset-0">
            <Image
              src={heroImage.src}
              alt={heroImage.alt}
              fill
              priority
              unoptimized
              sizes="100vw"
              className="object-cover object-[69%_center]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-espresso/80 via-espresso/45 to-espresso/10" />
            <div className="absolute inset-0 bg-gradient-to-t from-espresso/55 via-transparent to-transparent" />
          </div>
          <div className="relative z-10 max-w-[1440px] mx-auto px-5 lg:px-12 pt-20 pb-16 lg:pt-24 lg:pb-20">
            {/* Breadcrumb — как у остальных разделов каталога */}
            <nav
              className="flex items-center gap-2 text-sm text-white/75 mb-8"
              aria-label="Breadcrumb"
            >
              <Link href="/" className="hover:text-white/80 transition-colors">
                Главная
              </Link>
              <span>/</span>
              <Link
                href="/catalog"
                className="hover:text-white/80 transition-colors"
              >
                Каталог
              </Link>
              <span>/</span>
              <span className="text-white/80">Абажуры</span>
            </nav>
            <h1 className="font-serif text-5xl lg:text-7xl text-white leading-[1.0] tracking-tight mb-6">
              Абажуры макраме
            </h1>
            <p className="text-lg text-white/80 max-w-xl leading-relaxed">
              Плетёные абажуры ручной работы для дома и кафе. Сравните
              фотографии, размеры и цены, чтобы выбрать модель для своего
              пространства.
            </p>
          </div>
        </section>
        <CategoryFilters products={products} filters={[]} />
        <section className="max-w-5xl mx-auto px-5 lg:px-12 pb-20 space-y-8">
          <h2 className="font-serif text-3xl">Что проверить перед заказом</h2>
          <div className="grid md:grid-cols-3 gap-8 leading-relaxed">
            <div>
              <h3 className="font-medium mb-2">Размер и место</h3>
              <p>
                Сопоставьте диаметр и высоту из карточки с местом над столом или
                в комнате. Высоту подвеса измеряйте отдельно: она зависит от
                вашего светильника.
              </p>
            </div>
            <div>
              <h3 className="font-medium mb-2">Комплектация</h3>
              <p>
                Абажур и светильник — разные изделия. Если в названии указано
                «без патрона и провода», электрическая часть не входит в
                комплект. До покупки уточните совместимость крепления.
              </p>
            </div>
            <div>
              <h3 className="font-medium mb-2">Материал и уход</h3>
              <p>
                Материал указан для каждой модели. Уточните уход и допустимые
                условия использования; не устанавливайте изделие вплотную к
                источнику нагрева.
              </p>
            </div>
          </div>
          <div className="rounded-xl bg-sand p-6 space-y-3">
            <h2 className="font-serif text-3xl">Нужна помощь с выбором?</h2>
            <p>
              Подготовьте размеры места и фото интерьера. Обсудить модель и
              индивидуальный размер можно с Ольгой; срок и стоимость согласуем
              до заказа.
            </p>
            <Link
              href="/#order"
              className="inline-block underline text-terracotta"
            >
              Обсудить индивидуальный заказ
            </Link>
          </div>
          <p>
            Заказ оформляется на сайте. Стоимость и доступные варианты доставки
            проверяются при оформлении до перехода к оплате.{" "}
            <Link href="/offer" className="underline">
              Условия заказа и возврата
            </Link>
            .
          </p>
          <p>
            Для оформления кафе и ресторанов посмотрите{" "}
            <Link href="/b2b" className="underline">
              изделия для бизнеса
            </Link>
            .
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
