import type { Metadata } from "next";
import { AdventTeaser } from "@/components/stariva/advent-teaser";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { NEW_YEAR_FAQ } from "@/lib/catalog/product-faq";
import { getProductsResult } from "@/lib/catalog/service";
import { groupNewYearProducts, NEW_YEAR_PATH } from "@/lib/new-year";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { CollectionSection } from "./_components/collection-section";
import { NEW_YEAR_DESCRIPTION, NEW_YEAR_OG_IMAGE } from "./_components/data";
import { DeliverySection } from "./_components/delivery-section";
import { ExamplesSection } from "./_components/examples-section";
import { FaqSection } from "./_components/faq-section";
import { HeroSection } from "./_components/hero-section";
import { minSetPriceLabel, ornamentPriceLabel } from "./_components/pricing";
import { StorySection } from "./_components/story-section";
import { VideoSection } from "./_components/video-section";

// Каталог меняется редко, а страница — главный вход сезонного трафика:
// отдаём её из кэша и обновляем раз в 5 минут вместо рендера на каждый визит.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { products } = await getProductsResult();
  const groups = groupNewYearProducts(products);
  const setPrice = minSetPriceLabel(groups);
  const ornamentPrice = ornamentPriceLabel(groups);
  const pricePart =
    setPrice && ornamentPrice
      ? ` Наборы ${setPrice}, фигурки ${ornamentPrice}.`
      : "";
  const description = `Небьющиеся ёлочные украшения с народными орнаментами: красно-молочная «Русская сказка», сине-белый «Зимний лес», наборы и фигурки поштучно, подарочный футляр-шкатулка. Символ 2027 года — Красная Коза уже в коллекции.${pricePart} Изготовим за 2–4 дня, доставка Ozon.`;

  return {
    title: "Новогодние украшения 2027 — «Русская сказка» и «Зимний лес»",
    description,
    keywords: [
      "новогодние украшения",
      "новогодние украшения 2027",
      "ёлочные украшения",
      "набор ёлочных украшений",
      "небьющиеся ёлочные игрушки",
      "новогодние наборы",
      "украшения на ёлку",
      "новогодние фигурки",
      "подарочный набор украшений",
      "символ 2027 года",
      "Stariva",
    ],
    alternates: { canonical: `${SITE_URL}${NEW_YEAR_PATH}` },
    openGraph: {
      ...SITE_OPEN_GRAPH,
      title: "Новогодние украшения 2027 — «Русская сказка» и «Зимний лес»",
      description: NEW_YEAR_DESCRIPTION,
      url: `${SITE_URL}${NEW_YEAR_PATH}`,
      images: [
        {
          url: `${SITE_URL}${NEW_YEAR_OG_IMAGE}`,
          width: 1200,
          height: 630,
          alt: "Новогодние украшения «Русская сказка» на еловых ветвях",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "Новогодние наборы «Русская сказка» и «Зимний лес» — Stariva",
      description: NEW_YEAR_DESCRIPTION,
      images: [`${SITE_URL}${NEW_YEAR_OG_IMAGE}`],
    },
  };
}

export default async function NewYearPage() {
  const result = await getProductsResult();
  const groups = groupNewYearProducts(result.products);
  const unavailable = result.status === "unavailable";

  return (
    <>
      <Header variant="solid" selectedSectionHref={NEW_YEAR_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Каталог", href: "/catalog" },
          { name: "Новогодние украшения", href: NEW_YEAR_PATH },
        ]}
      />
      <FAQJsonLd items={NEW_YEAR_FAQ} />
      <main
        id="main-content"
        tabIndex={-1}
        className="ny-page bg-parchment pt-15 text-espresso lg:pt-17"
      >
        {/* Маркер деградированного билд-артефакта: по нему самопрогрев
            ISR-кэша (lib/catalog/warm-cache.ts) видит, что страницу надо
            перегенерировать. В рантайме рендер без базы бросает ошибку,
            поэтому маркер возможен только в запечённой при сборке версии. */}
        {unavailable && <span hidden data-catalog-unavailable="" />}
        <HeroSection
          setPrice={minSetPriceLabel(groups)}
          ornamentPrice={ornamentPriceLabel(groups)}
        />
        <AdventTeaser />
        <CollectionSection groups={groups} unavailable={unavailable} />
        <ExamplesSection />
        <VideoSection />
        <StorySection />
        <FaqSection />
        <DeliverySection />
      </main>
      <Footer />
    </>
  );
}
