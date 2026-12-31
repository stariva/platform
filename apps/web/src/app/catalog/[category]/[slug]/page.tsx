import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { BuyingGuide } from "@/components/stariva/buying-guide";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import {
  BreadcrumbJsonLd,
  FAQJsonLd,
  ProductJsonLd,
} from "@/components/stariva/json-ld";
import { MobileStickyBar } from "@/components/stariva/mobile-sticky-bar";
import { ProductAnalytics } from "@/components/stariva/product-analytics";
import { Reviews } from "@/components/stariva/reviews";
import { kitFaq, NEW_YEAR_FAQ } from "@/lib/catalog/product-faq";
import {
  productMetaDescription,
  productMetaTitle,
} from "@/lib/catalog/product-seo";
import {
  getProductBySlug,
  getProductByStaleSlug,
  getProductsByCategory,
  getReviews,
  summarizeRatings,
} from "@/lib/catalog/service";
import {
  IN_STOCK_SHIP_DAYS_RANGE,
  isKit,
  isPurchasable,
  shipsFromHandlingDays,
  shipsFromLabel,
} from "@/lib/in-stock";
import {
  madeToOrderLeadTime,
  madeToOrderLeadTimeDays,
} from "@/lib/made-to-order";
import { newYearSubcategoryFor } from "@/lib/new-year";
import {
  getCategoryBySlug,
  getProductSection,
  productHref,
} from "@/lib/products";
import { SITE_URL as BASE_URL, SITE_OPEN_GRAPH } from "@/lib/site-url";
import { ProductDetails } from "./product-details";

// ─── FAQ per category (mirrors product-details.tsx) ──────────────────────────
type FaqJsonLdEntry = { question: string; answer: string }[];

const categoryFaqJsonLd = (
  leadTime: string,
): Record<string, FaqJsonLdEntry> & {
  interior: FaqJsonLdEntry;
} => ({
  interior: [
    {
      question: "Из чего сделан абажур?",
      answer:
        "Все изделия создаются из натурального хлопкового шнура без синтетических добавок и химических красителей.",
    },
    {
      question: "Как ухаживать за изделием в технике макраме?",
      answer:
        "Раз в неделю смахивайте пыль мягкой щёткой. Пятно убирайте точечно: влажной губкой с каплей мягкого мыла, промокая, а не растирая. Целиком изделие лучше не мочить: шнур садится, а деревянные и металлические детали разбухают и ржавеют.",
    },
    {
      question: "Можно ли заказать нестандартный размер?",
      answer:
        "Да, мы принимаем индивидуальные заказы. Напишите в Telegram или позвоните.",
    },
    {
      question: "Как долго ждать заказ?",
      answer: `Готовые изделия отправляем в течение 1–3 дней. Изделия на заказ — ${leadTime}. Доставка по России через Ozon.`,
    },
  ],
  clothes: [
    {
      question: "Как подобрать размер?",
      answer:
        "Каждую вещь плетём под заказ: выберите стандартный размер или отправьте свои мерки — рост, обхват груди, талии и бёдер. Мастер проверит мерки и согласует детали до начала работы.",
    },
    {
      question: "Как стирать одежду, сплетённую в технике макраме?",
      answer:
        "Рекомендуем ручную стирку в прохладной воде с мягким средством. Сушите в расправленном виде горизонтально.",
    },
    {
      question: "Можно ли выбрать другой цвет?",
      answer: `Да. Любую модель сплетём в другом цвете шнура, точный оттенок согласуем перед плетением. Изготовление занимает ${leadTime}.`,
    },
    {
      question: "Как долго ждать заказ?",
      answer: `Готовые изделия отправляем в течение 1–3 дней. Изделия на заказ — ${leadTime}. Доставка по России через Ozon.`,
    },
  ],
  bags: [
    {
      question: "Насколько прочна сумка в технике макраме?",
      answer:
        "Хлопковый шнур очень прочный — авоськи выдерживают до 5–7 кг. Изделия рассчитаны на ежедневное использование.",
    },
    {
      question: "Как ухаживать за сумкой?",
      answer:
        "Стирайте вручную в тёплой воде с мягким мылом. Сушите в расправленном виде, избегая прямых солнечных лучей.",
    },
    {
      question: "Можно ли заказать нестандартный размер?",
      answer:
        "Да, принимаем индивидуальные заказы на сумки любого размера и формы. Напишите нам в Telegram.",
    },
    {
      question: "Как быстро доставят заказ?",
      answer:
        "Готовые изделия отправляем в течение 1–3 дней через Ozon. Доставка по всей России.",
    },
  ],
});

export const revalidate = 3600;

/** «Ёлка», «елочка», «ёлочки» — в названии товара и в тексте отзыва. */
const TREE_TOPIC = /[её]л(к|оч)/i;

interface ProductPageProps {
  params: Promise<{ category: string; slug: string }>;
}

export async function generateStaticParams() {
  const { getProducts } = await import("@/lib/catalog/service");
  const products = await getProducts();
  return products.map((p) => ({
    category: p.category,
    slug: p.slug,
  }));
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { category: categorySlug, slug } = await params;
  const product = await getProductBySlug(slug);
  const category = getCategoryBySlug(categorySlug);

  if (!product || !category || product.category !== categorySlug) return {};

  const title = productMetaTitle(product);
  const description = productMetaDescription(product);
  const url = `/catalog/${categorySlug}/${slug}`;
  const image =
    product.images[0] ??
    "https://cdn.stariva.ru/site/images/about/founder-2026.jpg";
  const isExternal = image.startsWith("http");

  return {
    title,
    description,
    alternates: {
      canonical: `${BASE_URL}${url}`,
      types: {
        "text/markdown": [
          {
            url: `${BASE_URL}${url}/index.md`,
            title: `${product.name} — Markdown-версия`,
          },
        ],
      },
    },
    openGraph: {
      ...SITE_OPEN_GRAPH,
      type: "website",
      title,
      description,
      url: `${BASE_URL}${url}`,
      images: [
        {
          url: isExternal ? image : `${BASE_URL}${image}`,
          width: 800,
          height: 1000,
          alt: product.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [isExternal ? image : `${BASE_URL}${image}`],
    },
  };
}

/** Renders a product with its rating, reviews, and related products. */
export default async function ProductPage({ params }: ProductPageProps) {
  const { category: categorySlug, slug } = await params;
  const product = await getProductBySlug(slug);
  const category = getCategoryBySlug(categorySlug);

  if (!product || !category || product.category !== categorySlug) {
    // Переименованный или перенесённый товар: старый адрес остаётся в
    // поиске и чужих ссылках, ведём на текущий
    const current = product ?? (await getProductByStaleSlug(slug));
    if (current) permanentRedirect(productHref(current));
    notFound();
  }

  const allCategoryProducts = await getProductsByCategory(categorySlug);
  // Сначала похожие из той же подкатегории, затем остальные из категории
  const relatedProducts = allCategoryProducts
    .filter((p) => p.id !== product.id)
    .sort(
      (a, b) =>
        Number(b.subcategory === product.subcategory) -
        Number(a.subcategory === product.subcategory),
    )
    .slice(0, 3);

  const url = `/catalog/${categorySlug}/${slug}`;
  const section = getProductSection(category, product.subcategory);

  const productReviews = await getReviews({ productId: product.id });
  const rating = summarizeRatings(productReviews);
  // Google не разрешает размечать отзывы, собранные на других площадках, —
  // отзывы с Авито показываем, но в разметку товара не отдаём
  const markupReviews = productReviews.filter((r) => r.source !== "avito");
  const faq = categoryFaqJsonLd(madeToOrderLeadTime(product));
  // У набора своих отзывов пока нет: показываем отзывы о готовых ёлках
  const kitTreeReviews = isKit(product) && TREE_TOPIC.test(product.name);

  return (
    <>
      <ProductAnalytics
        product={{
          id: product.slug,
          name: product.name,
          price: product.price,
          category: product.category,
        }}
      />
      <Header variant="solid" selectedSectionHref={section.href} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Каталог", href: "/catalog" },
          { name: section.name, href: section.href },
          { name: product.name, href: url },
        ]}
      />
      <ProductJsonLd
        name={product.name}
        description={productMetaDescription(product)}
        image={product.images.map((img) =>
          img.startsWith("http") ? img : `${BASE_URL}${img}`,
        )}
        price={product.price}
        currency={product.currency}
        inStock={isPurchasable(product)}
        madeToOrder={product.madeToOrder}
        handlingDays={
          isPurchasable(product)
            ? (shipsFromHandlingDays(product.slug) ?? IN_STOCK_SHIP_DAYS_RANGE)
            : madeToOrderLeadTimeDays(product)
        }
        url={url}
        category={product.category}
        subcategory={product.subcategory}
        material={product.material}
        color={product.color}
        rating={summarizeRatings(markupReviews)}
        reviews={markupReviews}
      />
      <FAQJsonLd
        items={
          isKit(product)
            ? kitFaq(
                isPurchasable(product) ? shipsFromLabel(product.slug) : null,
              )
            : newYearSubcategoryFor(product)
              ? NEW_YEAR_FAQ
              : (faq[categorySlug] ?? faq.interior)
        }
      />
      <ProductDetails
        product={product}
        category={category}
        categorySlug={categorySlug}
        relatedProducts={relatedProducts}
        rating={rating}
      />
      <BuyingGuide product={product} />
      <Reviews
        productId={product.id}
        heading="Отзывы о товаре"
        {...(kitTreeReviews && {
          fallbackTopic: TREE_TOPIC,
          fallbackHeading: "Отзывы о моих ёлках",
          fallbackNote:
            "О наборе отзывов пока нет — вот что пишут о готовых ёлках, которые я сплела.",
        })}
      />
      <Footer />
      <MobileStickyBar />
    </>
  );
}
