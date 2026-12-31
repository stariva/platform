import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { BreadcrumbJsonLd, ItemListJsonLd } from "@/components/stariva/json-ld";
import { ProductCardImages } from "@/components/stariva/product-card-images";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getFeaturedProducts } from "@/lib/catalog/service";
import type { Product } from "@/lib/catalog/types";
import { isPurchasable } from "@/lib/in-stock";
import { catalogSections, formatPrice, productHref } from "@/lib/products";
import { SITE_URL as BASE_URL, SITE_OPEN_GRAPH } from "@/lib/site-url";
import { absoluteImageUrl } from "@/lib/workshops-data";

// Рендерим страницу динамически на каждый запрос: сборка образа идёт без
// боевых Ozon-креденшелов (Dockerfile копирует .env.example), поэтому
// статическая генерация на билде всегда даёт пустой каталог. Кэширование
// данных Ozon на 1 час обеспечивает revalidate у fetch() в api-client.ts.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Изделия макраме ручной работы: одежда, абажуры, сумки, декор",
  description:
    "Каталог изделий ручного макраме: платья, абажуры, сумки и декор интерьера из натурального хлопка. Купить на сайте с доставкой по России.",
  alternates: {
    canonical: `${BASE_URL}/catalog`,
    types: {
      "text/markdown": [
        {
          url: `${BASE_URL}/catalog/index.md`,
          title: "Каталог Stariva — Markdown-версия",
        },
      ],
    },
  },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    type: "website",
    title: "Каталог Stariva — изделия в технике макраме ручной работы",
    description:
      "Платья, абажуры, сумки и декор интерьера из натурального хлопка. Купить на сайте с доставкой по России.",
    url: `${BASE_URL}/catalog`,
    images: [
      {
        url: `https://cdn.stariva.ru/site/images/catalog/category-interior.jpg`,
        width: 1200,
        height: 800,
        alt: "Каталог Stariva",
      },
    ],
  },
};

async function FeaturedProducts() {
  const featuredProducts = await getFeaturedProducts();

  return (
    <div className="grid md:grid-cols-3 gap-8">
      {featuredProducts.map((product, i) => (
        <ProductCard key={product.id} product={product} index={i} />
      ))}
    </div>
  );
}

/** Показывает ссылку на товар, его цену и доступность в общем каталоге. */
function ProductCard({ product }: { product: Product; index?: number }) {
  return (
    <Link href={productHref(product)} className="group block">
      <div className="relative aspect-[3/4] rounded-xl overflow-hidden mb-4 bg-cream">
        <ProductCardImages
          images={product.images}
          alt={product.name}
          sizes="(max-width: 768px) 100vw, 33vw"
        />
        {product.oldPrice && (
          <span className="absolute top-4 left-4 bg-terracotta text-white label-caps px-3 py-1 rounded-full">
            Скидка
          </span>
        )}
      </div>
      <h3 className="font-serif text-xl text-espresso mb-1 group-hover:text-terracotta transition-colors">
        {product.name}
      </h3>
      <p className="text-taupe text-sm mb-2 line-clamp-1">
        {product.shortDescription}
      </p>
      <div className="flex items-baseline gap-2">
        <span className="font-medium text-espresso">
          {formatPrice(product.price)}
        </span>
        {product.oldPrice && (
          <span className="text-taupe line-through text-sm">
            {formatPrice(product.oldPrice)}
          </span>
        )}
      </div>
      <p
        className={`mt-1.5 label-caps text-[11px] ${
          isPurchasable(product)
            ? "text-sage"
            : product.madeToOrder
              ? "text-terracotta/90"
              : "text-taupe"
        }`}
      >
        {isPurchasable(product)
          ? "В наличии"
          : product.madeToOrder
            ? "Под заказ"
            : "Нет в наличии"}
      </p>
    </Link>
  );
}

function ProductsSkeleton() {
  return (
    <div className="grid md:grid-cols-3 gap-8">
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-3">
          <Skeleton className="aspect-[3/4] rounded-xl bg-cream" />
          <Skeleton className="h-6 w-3/4 bg-cream" />
          <Skeleton className="h-4 w-1/2 bg-cream" />
          <Skeleton className="h-5 w-1/4 bg-cream" />
        </div>
      ))}
    </div>
  );
}

export default async function CatalogPage() {
  return (
    <>
      <Header variant="solid" />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Каталог", href: "/catalog" },
        ]}
      />
      <ItemListJsonLd
        name="Каталог Stariva — изделия в технике макраме"
        url="/catalog"
        items={catalogSections.map((section) => ({
          name: section.label,
          url: section.href,
          image: absoluteImageUrl(BASE_URL, section.image),
        }))}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-parchment"
      >
        {/* Hero */}
        <section className="pt-32 pb-16 px-4">
          <div className="max-w-6xl mx-auto text-center">
            <span className="label-caps text-terracotta mb-4 block">
              Каталог
            </span>
            <h1 className="font-serif text-4xl md:text-5xl lg:text-6xl text-espresso mb-6 text-balance">
              Изделия ручной работы
            </h1>
            <p className="text-taupe text-lg max-w-2xl mx-auto">
              Каждое изделие создаётся вручную из натурального хлопка. Срок
              изготовления — от 2 до 4 дней в зависимости от сложности.
            </p>
          </div>
        </section>

        {/* Categories Grid */}
        <section className="pb-20 px-4">
          <div className="max-w-6xl mx-auto">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {catalogSections.map((section, index) => (
                <Link
                  key={section.href}
                  href={section.href}
                  className="group block relative aspect-[4/5] rounded-2xl overflow-hidden"
                >
                  <Image
                    src={section.image}
                    alt={section.label}
                    fill
                    loading={index === 0 ? "eager" : "lazy"}
                    className="object-cover transition-transform duration-700 group-hover:scale-105"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-espresso/70 via-espresso/20 to-transparent" />
                  <div className="absolute inset-0 flex flex-col justify-end p-6 text-white">
                    <h2 className="font-serif text-2xl md:text-3xl mb-2">
                      {section.label}
                    </h2>
                    <p className="text-white/80 text-sm line-clamp-2">
                      {section.desc}
                    </p>
                    <span className="mt-4 label-caps text-white/60 group-hover:text-white transition-colors">
                      Смотреть →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Featured Products */}
        <section className="pb-24 px-4">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-end justify-between mb-10">
              <div>
                <span className="label-caps text-terracotta mb-2 block">
                  Популярное
                </span>
                <h2 className="font-serif text-3xl md:text-4xl text-espresso">
                  Хиты продаж
                </h2>
              </div>
            </div>

            <Suspense fallback={<ProductsSkeleton />}>
              <FeaturedProducts />
            </Suspense>
          </div>
        </section>

        {/* CTA Banner */}
        <section className="pb-24 px-4">
          <div className="max-w-6xl mx-auto">
            <div className="relative rounded-2xl overflow-hidden bg-espresso text-white p-8 md:p-12">
              <div className="relative z-10 max-w-xl">
                <span className="label-caps text-cream/60 mb-4 block">
                  Индивидуальный заказ
                </span>
                <h2 className="font-serif text-3xl md:text-4xl mb-4">
                  Не нашли то, что искали?
                </h2>
                <p className="text-cream/80 mb-6">
                  Я создаю изделия по индивидуальным размерам и дизайну.
                  Расскажите о вашей идее, и я воплощу её в жизнь.
                </p>
                <Button
                  asChild
                  className="inline-flex items-center gap-2 bg-terracotta hover:bg-terracotta/90 text-white px-6 py-3 h-auto rounded-full transition-colors label-caps"
                >
                  <Link href="/#order">Написать мастеру</Link>
                </Button>
              </div>
              <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10">
                <svg
                  viewBox="0 0 100 100"
                  aria-hidden="true"
                  className="h-full w-full"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.5"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="30"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.5"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.5"
                  />
                </svg>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
