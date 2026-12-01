import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AddToCartButton } from "@/components/stariva/add-to-cart-button";
import { ContactMasterButton } from "@/components/stariva/contact-master";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import {
  BreadcrumbJsonLd,
  FAQJsonLd,
  ItemListJsonLd,
} from "@/components/stariva/json-ld";
import { NewYearCountdown } from "@/components/stariva/new-year-countdown";
import { Button } from "@/components/ui/button";
import { NEW_YEAR_FAQ } from "@/lib/catalog/product-faq";
import { getProductsResult } from "@/lib/catalog/service";
import type { Product } from "@/lib/catalog/types";
import { isCatalogProductBuyable } from "@/lib/commerce/catalog";
import {
  groupNewYearProducts,
  isNewYearProductPurchasable,
  NEW_YEAR_MATERIAL_COPY,
  NEW_YEAR_PATH,
  type NewYearProductGroups,
  type NewYearSharedOrnamentSpecs,
  newYearDisplayName,
  newYearProductImage,
  ornamentDetailForSlug,
  ornamentIdForSlug,
  ornamentMeaningForSlug,
  sharedNewYearOrnamentSpecs,
  toNewYearConfiguratorProduct,
} from "@/lib/new-year";
import { formatPrice, productHref } from "@/lib/products";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { absoluteImageUrl } from "@/lib/workshops-data";
import {
  NewYearConfigurator,
  SelectOrnamentButton,
} from "./_components/new-year-configurator";
import { NewYearHeroMedia } from "./_components/new-year-hero-media";
import { NewYearVideo } from "./_components/new-year-video";

// Каталог меняется редко, а страница — главный вход сезонного трафика:
// отдаём её из кэша и обновляем раз в 5 минут вместо рендера на каждый визит.
export const revalidate = 300;

const NEW_YEAR_EXAMPLES = [
  {
    src: "/images/new-year/examples-tree.webp",
    alt: "Красно-молочные новогодние фигурки с народными узорами на ёлке",
  },
  {
    src: "/images/new-year/examples-hands.webp",
    alt: "Новогодняя фигурка в руке на фоне ёлки и гирлянды",
  },
  {
    src: "/images/new-year/examples-table.webp",
    alt: "Новогодние фигурки на деревянном столе среди еловых ветвей",
  },
  {
    src: "/images/new-year/examples-closeup.webp",
    alt: "Петух и резной наличник крупным планом на деревянной поверхности",
  },
  {
    src: "/images/new-year/examples-cozy.webp",
    alt: "Новогодние украшения на столе рядом со свечой, книгой и чашкой какао",
  },
] as const;

const NEW_YEAR_VIDEOS = {
  wide: {
    src: "/videos/new-year/star-in-hands.mp4",
    poster: "/videos/new-year/star-in-hands-poster.webp",
    label:
      "Красная новогодняя звезда с молочным орнаментом в руках на фоне ёлки",
    title: "Форма и объём",
    text: "Фигурка в руке — видно настоящий масштаб и тёплый красный оттенок в домашнем свете.",
  },
  vertical: [
    {
      src: "/videos/new-year/kozlik-on-tree.mp4",
      poster: "/videos/new-year/kozlik-on-tree-poster.webp",
      label:
        "Красный козлик с молочным цветочным орнаментом висит на еловой ветке",
      title: "На ветке",
      text: "Как украшения смотрятся среди еловых лап в свете гирлянды.",
    },
    {
      src: "/videos/new-year/kozlik-in-hands.mp4",
      poster: "/videos/new-year/kozlik-in-hands-poster.webp",
      label:
        "Красный козлик с молочным цветочным орнаментом в руках на фоне подарочной коробки",
      title: "В руках",
      text: "Рельефная фактура и двухцветный узор крупным планом.",
    },
  ],
} as const;

const NEW_YEAR_PACKAGING = [
  {
    src: "/images/new-year/gift-box-closed.webp",
    alt: "Закрытая красная подарочная коробка с молочным растительным орнаментом и надписью «Зимний уют»",
    title: "Готова к вручению",
    text: "Закрытая коробка выглядит как самостоятельный подарок — дополнительно упаковывать её не нужно.",
  },
  {
    src: "/images/new-year/gift-box-open.webp",
    alt: "Красная выдвижная подарочная коробка, приоткрытая вместе с внутренним ложементом для украшений",
    title: "Выдвижной ящик",
    text: "Крышка сдвигается в сторону и открывает аккуратный ряд ячеек для каждой фигурки.",
  },
  {
    src: "/images/new-year/gift-box-inside.webp",
    alt: "Открытая подарочная коробка с новогодними украшениями внутри индивидуальных ячеек",
    title: "Фигурки на своих местах",
    text: "Внутри украшения разложены по отдельным углублениям, чтобы не соприкасаться в дороге.",
  },
] as const;

const NEW_YEAR_DESCRIPTION =
  "Готовые наборы маленьких историй для вашей ёлки. Украшения с народными орнаментами и праздничная упаковка.";
// VK и старые клиенты Telegram не умеют WebP в превью ссылок — отдаём JPEG
const NEW_YEAR_OG_IMAGE = "/images/new-year/og-russkaya-skazka.jpg";

/** «от 648 ₽» — самый доступный готовый набор коллекции. */
function minSetPriceLabel(groups: NewYearProductGroups): string | undefined {
  const prices = groups.sets
    .filter(isNewYearProductPurchasable)
    .map((product) => product.price);
  if (prices.length === 0) return undefined;
  return `от ${formatPrice(Math.min(...prices))}`;
}

/** «по 108 ₽» при единой цене фигурок, «от 108 ₽» — при разной. */
function ornamentPriceLabel(groups: NewYearProductGroups): string | undefined {
  const prices = groups.ornaments
    .filter(isNewYearProductPurchasable)
    .map((product) => product.price);
  if (prices.length === 0) return undefined;
  const min = Math.min(...prices);
  const uniform = prices.every((price) => price === min);
  return `${uniform ? "по" : "от"} ${formatPrice(min)}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const { products } = await getProductsResult();
  const groups = groupNewYearProducts(products);
  const setPrice = minSetPriceLabel(groups);
  const ornamentPrice = ornamentPriceLabel(groups);
  const pricePart =
    setPrice && ornamentPrice
      ? ` Наборы ${setPrice}, фигурки ${ornamentPrice}.`
      : "";
  const description = `Небьющиеся ёлочные украшения с народными орнаментами: наборы и фигурки поштучно, подарочный футляр-шкатулка. Символ 2027 года — Красная Коза уже в коллекции.${pricePart} Изготовим за 2–4 дня, доставка Ozon.`;

  return {
    title: "Новогодние украшения 2027 — небьющиеся наборы «Русская сказка»",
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
      title: "Новогодние украшения 2027 — коллекция «Русская сказка» Stariva",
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
      title: "Новогодние наборы «Русская сказка» — Stariva",
      description: NEW_YEAR_DESCRIPTION,
      images: [`${SITE_URL}${NEW_YEAR_OG_IMAGE}`],
    },
  };
}

function ornamentFulfillmentLabel(
  product: Product | undefined,
  unavailable: boolean,
): string {
  if (isCatalogProductBuyable(product)) return "В наличии · доставка Ozon";
  if (isNewYearProductPurchasable(product)) {
    return "Изготовим за 2–4 дня · доставка Ozon";
  }
  if (unavailable) return "Не удалось проверить цену и наличие";
  return product ? "Сейчас нет в продаже" : "Готовим к продаже";
}

function Purchase({
  product,
  name,
  unavailable,
  sharedSpecs,
  sharedFulfillment,
}: {
  product?: Product;
  name: string;
  unavailable: boolean;
  sharedSpecs?: NewYearSharedOrnamentSpecs;
  sharedFulfillment?: string;
}) {
  const buyable = isCatalogProductBuyable(product);
  const madeToOrderBuyable = isNewYearProductPurchasable(product);
  const dimensions =
    product?.dimensions && product.dimensions.trim() !== sharedSpecs?.dimensions
      ? product.dimensions
      : undefined;
  const color =
    product?.color && product.color.trim() !== sharedSpecs?.color
      ? product.color
      : undefined;
  const hasCardSpecs = Boolean(dimensions || color);
  const fulfillment = ornamentFulfillmentLabel(product, unavailable);
  const showFulfillment = fulfillment !== sharedFulfillment;

  return (
    <div className="mt-auto flex flex-col gap-3 pt-5">
      {hasCardSpecs && (
        <dl className="flex flex-col gap-1 text-sm text-taupe">
          {dimensions && (
            <div>
              <dt className="inline">Размер: </dt>
              <dd className="inline">{dimensions}</dd>
            </div>
          )}
          {color && (
            <div>
              <dt className="inline">Цвет: </dt>
              <dd className="inline">{color}</dd>
            </div>
          )}
        </dl>
      )}
      {showFulfillment && <p className="text-sm text-taupe">{fulfillment}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {product && (
          <p className="text-xl font-medium tabular-nums">
            {formatPrice(product.price, product.currency)}
          </p>
        )}
        {buyable && product ? (
          <AddToCartButton product={product} />
        ) : madeToOrderBuyable && product ? (
          <SelectOrnamentButton slug={product.slug} name={name} />
        ) : (
          <ContactMasterButton
            source="new-year-collection"
            withPageLink
            message={`Здравствуйте! Интересуют новогодние украшения «${name}». Подскажите цену, размеры, комплектацию и срок отправки.`}
            className="min-h-11 rounded-md border border-espresso/25 px-4 py-3 text-sm transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            Уточнить заказ
          </ContactMasterButton>
        )}
      </div>
    </div>
  );
}

function Collection({
  groups,
  unavailable,
}: {
  groups: NewYearProductGroups;
  unavailable: boolean;
}) {
  const sharedSpecs = sharedNewYearOrnamentSpecs(groups.ornaments);
  const ornamentFulfillments = groups.ornaments
    .filter(
      (product) =>
        isCatalogProductBuyable(product) ||
        isNewYearProductPurchasable(product),
    )
    .map((product) => ornamentFulfillmentLabel(product, unavailable));
  const sharedFulfillment =
    ornamentFulfillments.length > 0 &&
    ornamentFulfillments.every((label) => label === ornamentFulfillments[0])
      ? ornamentFulfillments[0]
      : undefined;
  const hasSharedOverview = Boolean(
    sharedSpecs.dimensions || sharedSpecs.color || sharedFulfillment,
  );

  const collectionItems = [
    ...groups.sets,
    ...groups.ornaments,
    ...groups.boxes,
  ];

  return (
    <>
      {collectionItems.length > 0 && (
        <ItemListJsonLd
          name="Новогодние украшения — коллекция «Русская сказка»"
          url={NEW_YEAR_PATH}
          items={collectionItems.map((product) => ({
            name: product.name,
            url: productHref(product),
            image: absoluteImageUrl(SITE_URL, newYearProductImage(product)),
            price: product.price,
            currency: product.currency,
            // Как в ProductJsonLd: под заказ — BackOrder, снятое — OutOfStock
            availability: isCatalogProductBuyable(product)
              ? "InStock"
              : isNewYearProductPurchasable(product)
                ? "BackOrder"
                : "OutOfStock",
          }))}
        />
      )}
      <NewYearConfigurator
        ornaments={groups.ornaments.map(toNewYearConfiguratorProduct)}
        sets={groups.sets.map(toNewYearConfiguratorProduct)}
        boxes={groups.boxes.map(toNewYearConfiguratorProduct)}
        catalogUnavailable={unavailable}
      />
      <section
        id="packaging"
        className="ny-section"
        aria-labelledby="packaging-title"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="ny-eyebrow">Подарочный набор</p>
            <h2 id="packaging-title" className="ny-heading">
              Подарочный футляр-шкатулка
            </h2>
          </div>
          <p className="max-w-md leading-relaxed text-taupe">
            Красный выдвижной футляр с молочным орнаментом и отдельными
            ячейками: на 7 фигурок — для небольшой семёрки, на 14 — для
            «Сказочного терема» и больших наборов, собранных поштучно. В нём
            удобно дарить коллекцию без дополнительной упаковки и бережно
            хранить игрушки из года в год.
          </p>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {NEW_YEAR_PACKAGING.map((item) => (
            <figure
              key={item.src}
              className="group overflow-hidden rounded-3xl bg-sand"
            >
              <span className="relative block aspect-square overflow-hidden">
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
                />
              </span>
              <figcaption className="p-5">
                <h3 className="font-serif text-2xl text-espresso">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  {item.text}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section
        id="ornaments"
        className="ny-section scroll-mt-24"
        aria-labelledby="ornaments-title"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="ny-eyebrow">Все образы коллекции</p>
            <h2 id="ornaments-title" className="ny-heading">
              Фигурки по отдельности
            </h2>
            {groups.ornaments.length > 0 && (
              <p className="mt-5 max-w-2xl text-taupe">
                Рассмотрите каждый сюжет в деталях. Отметьте любые 7 или больше
                фигурок в «Свой набор» — можно собрать как разные образы, так и
                парные игрушки на ёлку.
              </p>
            )}
          </div>
          {groups.ornaments.length > 0 && hasSharedOverview && (
            <dl className="flex flex-col gap-1.5 rounded-2xl border border-espresso/10 bg-(--ny-paper) px-5 py-4 text-sm text-taupe lg:shrink-0">
              {sharedSpecs.dimensions && (
                <div>
                  <dt className="inline font-medium text-espresso">Размер: </dt>
                  <dd className="inline">{sharedSpecs.dimensions}</dd>
                </div>
              )}
              {sharedSpecs.color && (
                <div>
                  <dt className="inline font-medium text-espresso">Цвет: </dt>
                  <dd className="inline">{sharedSpecs.color}</dd>
                </div>
              )}
              {sharedFulfillment && (
                <div className="pt-1 text-espresso/80">
                  <dt className="sr-only">Срок изготовления и доставка: </dt>
                  <dd className="inline">{sharedFulfillment}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
        {groups.ornaments.length > 0 ? (
          <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {groups.ornaments.map((product, index) => {
              const displayName = newYearDisplayName(product);
              const meaning = ornamentMeaningForSlug(product.slug);
              return (
                <article
                  key={product.slug}
                  id={product.slug}
                  className="flex scroll-mt-24 flex-col"
                >
                  <div className="ny-ornament-art">
                    <span
                      className="absolute left-5 top-4 text-xs text-taupe"
                      aria-hidden="true"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <Image
                      src={newYearProductImage(product)}
                      alt={`Новогоднее украшение «${displayName}»`}
                      width={240}
                      height={260}
                      className="h-52 w-full object-contain p-4 transition-transform duration-300 motion-safe:hover:scale-105 sm:h-60"
                    />
                    {ornamentIdForSlug(product.slug) === "koza" && (
                      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-(--ny-accent) px-3 py-1 text-xs font-medium text-white shadow-sm">
                        Символ 2027 года
                      </span>
                    )}
                  </div>
                  <h3 className="mt-5 font-serif text-2xl">
                    <Link
                      href={productHref(product)}
                      className="underline-offset-4 hover:underline"
                    >
                      {displayName}
                    </Link>
                  </h3>
                  {meaning && (
                    <p className="mt-2 text-sm font-medium leading-snug text-espresso">
                      {meaning}
                    </p>
                  )}
                  <p className="mt-1.5 text-sm leading-relaxed text-taupe">
                    {ornamentDetailForSlug(product.slug) ||
                      product.shortDescription ||
                      "Новогоднее украшение из коллекции «Русская сказка»."}
                  </p>
                  <Purchase
                    product={product}
                    name={displayName}
                    unavailable={unavailable}
                    sharedSpecs={sharedSpecs}
                    sharedFulfillment={sharedFulfillment}
                  />
                </article>
              );
            })}
          </div>
        ) : (
          <>
            <p className="mt-5 text-taupe">
              {unavailable
                ? "Не удалось загрузить фигурки коллекции."
                : "Фигурки пока не опубликованы в каталоге."}
            </p>
            <ContactMasterButton
              source="new-year-collection"
              withPageLink
              message="Здравствуйте! Подскажите, как заказать новогодние украшения из коллекции «Русская сказка»."
              className="mt-5 min-h-11 rounded-md border border-espresso/25 px-4 py-3 text-sm transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-4"
            >
              Уточнить заказ
            </ContactMasterButton>
          </>
        )}
      </section>
    </>
  );
}

export default async function NewYearPage() {
  const result = await getProductsResult();
  const groups = groupNewYearProducts(result.products);
  const unavailable = result.status === "unavailable";
  const setPrice = minSetPriceLabel(groups);
  const ornamentPrice = ornamentPriceLabel(groups);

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
      <main className="ny-page bg-parchment pt-15 text-espresso lg:pt-17">
        <section className="ny-hero" aria-labelledby="new-year-title">
          {/* На телефоне порядок задают order-*: заголовок, цена и кнопки —
              сразу на первом экране, затем медиа-коллаж и описание. */}
          <div className="ny-hero-copy">
            <div className="order-1 flex flex-col items-start">
              <nav
                aria-label="Хлебные крошки"
                className="mb-5 flex flex-wrap items-center gap-2 text-xs text-taupe"
              >
                <Link
                  href="/catalog"
                  className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                >
                  Каталог
                </Link>
                <span aria-hidden="true">/</span>
                <span>Новогодние украшения</span>
              </nav>
              <p className="ny-eyebrow">
                Stariva · Новогодние наборы к 2027 году
              </p>
              <h1 id="new-year-title" className="ny-hero-title">
                <span className="sr-only">Новогодние украшения </span>
                Русская
                <br />
                <span>сказка</span>
              </h1>
              <p className="mt-4 inline-flex items-center rounded-full bg-(--ny-accent) px-3.5 py-1.5 text-[13px] font-medium text-white">
                Символ 2027 года — Красная Коза — уже в коллекции
              </p>
              {(setPrice || ornamentPrice) && (
                <p className="mt-4 font-serif text-2xl text-espresso">
                  {setPrice && <>Наборы {setPrice}</>}
                  {setPrice && ornamentPrice && (
                    <span className="text-taupe"> · </span>
                  )}
                  {ornamentPrice && (
                    <span className="text-lg text-taupe">
                      фигурки {ornamentPrice}
                    </span>
                  )}
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <Button asChild size="lg" className="min-h-12 px-4 sm:px-6">
                  <a href="#configurator">Выбрать набор</a>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="min-h-12 px-4 sm:px-6"
                >
                  <a href="#ornaments">Фигурки по отдельности</a>
                </Button>
              </div>
              {/* Дедлайн сезонной отправки: после 20 декабря плашку нужно убрать. */}
              <p className="mt-4 max-w-md text-[13px] leading-snug text-taupe">
                <span className="font-medium text-espresso">
                  Закажите до 20 декабря
                </span>{" "}
                — успеем изготовить и отправить к празднику. До Нового года{" "}
                <NewYearCountdown />.
              </p>
            </div>
            <div className="order-3 flex flex-col items-start">
              <p className="mt-5 max-w-md text-base leading-relaxed text-taupe xl:text-lg">
                Готовые наборы ёлочных украшений с народными орнаментами.
                Выберите близкий сердцу состав, добавьте подарочный
                футляр-шкатулку — и тёплый семейный подарок собран.
              </p>
              <figure className="mt-5 flex max-w-md items-center gap-3 rounded-2xl border border-espresso/10 bg-(--ny-paper) p-2.5 pr-4">
                <span className="relative size-24 shrink-0 overflow-hidden rounded-xl sm:size-28">
                  <Image
                    src="/images/new-year/macro-hands.webp"
                    alt="Макро-фото новогодней фигурки в руке: виден масштаб относительно пальцев и матовая красно-молочная фактура"
                    fill
                    sizes="(max-width: 640px) 96px, 112px"
                    className="object-cover"
                  />
                </span>
                <figcaption className="text-[13px] leading-snug text-espresso sm:text-sm">
                  {NEW_YEAR_MATERIAL_COPY}
                </figcaption>
              </figure>
              <p className="mt-6 text-xs tracking-wide text-taupe">
                Авторская коллекция Ольги Карпычевой · вдохновлена русской
                домовой резьбой и вышивкой
              </p>
            </div>
          </div>
          <figure className="ny-hero-art order-2">
            <NewYearHeroMedia />
            <figcaption className="sr-only">
              Ёлочный шар, резной наличник, балалайка, петух и баранка.
            </figcaption>
          </figure>
        </section>
        <div className="ny-ribbon">
          <span>Высота фигурок 8–10 см</span>
          <span aria-hidden="true">✳</span>
          <span>Лёгкие и небьющиеся · с подвесами</span>
          <span aria-hidden="true">✳</span>
          <span>Изготовим за 2–4 дня · доставка Ozon</span>
        </div>
        <Collection groups={groups} unavailable={unavailable} />
        <section
          id="examples"
          className="ny-section"
          aria-labelledby="examples-title"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="ny-eyebrow">Примеры работ</p>
              <h2 id="examples-title" className="ny-heading">
                Так фигурки выглядят дома
              </h2>
            </div>
            <p className="max-w-md leading-relaxed text-taupe">
              Фотографии показывают живой оттенок, рельефную фактуру и масштаб
              украшений на еловых ветвях и в домашнем интерьере.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-12">
            {NEW_YEAR_EXAMPLES.map((example, index) => (
              <figure
                key={example.src}
                className={
                  index === 0
                    ? "group relative aspect-4/3 overflow-hidden rounded-3xl bg-sand md:col-span-7"
                    : index === 1
                      ? "group relative aspect-4/3 overflow-hidden rounded-3xl bg-sand md:col-span-5"
                      : "group relative aspect-4/3 overflow-hidden rounded-3xl bg-sand md:col-span-4"
                }
              >
                <Image
                  src={example.src}
                  alt={example.alt}
                  fill
                  sizes={
                    index === 0
                      ? "(max-width: 768px) 100vw, 58vw"
                      : index === 1
                        ? "(max-width: 768px) 100vw, 42vw"
                        : "(max-width: 768px) 100vw, 33vw"
                  }
                  className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
                />
              </figure>
            ))}
          </div>
        </section>
        <section
          id="video"
          className="ny-section"
          aria-labelledby="video-title"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="ny-eyebrow">Видео</p>
              <h2 id="video-title" className="ny-heading">
                Коллекция в движении
              </h2>
            </div>
            <p className="max-w-md leading-relaxed text-taupe">
              Короткие ролики показывают объём фигурок, глубину красного цвета и
              то, как украшения выглядят в руках и на ёлке.
            </p>
          </div>
          <div className="mt-10 grid gap-4 lg:grid-cols-12">
            <figure className="overflow-hidden rounded-3xl bg-sand lg:col-span-7">
              <span className="relative block aspect-3/2 overflow-hidden bg-espresso/5">
                <NewYearVideo
                  src={NEW_YEAR_VIDEOS.wide.src}
                  poster={NEW_YEAR_VIDEOS.wide.poster}
                  label={NEW_YEAR_VIDEOS.wide.label}
                  className="absolute inset-0"
                />
              </span>
              <figcaption className="p-5">
                <h3 className="font-serif text-2xl text-espresso">
                  {NEW_YEAR_VIDEOS.wide.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  {NEW_YEAR_VIDEOS.wide.text}
                </p>
              </figcaption>
            </figure>
            <div className="grid grid-cols-2 gap-4 self-start lg:col-span-5">
              {NEW_YEAR_VIDEOS.vertical.map((video) => (
                <figure
                  key={video.src}
                  className="overflow-hidden rounded-3xl bg-sand"
                >
                  <span className="relative block aspect-9/16 overflow-hidden bg-espresso/5">
                    <NewYearVideo
                      src={video.src}
                      poster={video.poster}
                      label={video.label}
                      className="absolute inset-0"
                    />
                  </span>
                  <figcaption className="p-3 sm:p-4">
                    <h3 className="font-serif text-base text-espresso sm:text-xl">
                      {video.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-taupe sm:text-sm">
                      {video.text}
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
        <section className="bg-sand">
          <div className="ny-section grid gap-10 md:grid-cols-2">
            <div>
              <p className="ny-eyebrow">Знакомые узоры. Новая форма.</p>
              <h2 className="ny-heading">
                Из сказки —<br />
                на вашу ёлку
              </h2>
            </div>
            <div className="flex flex-col gap-5 text-taupe leading-relaxed">
              <p>
                Ёлочный шар, расписная матрёшка, нарядный петух, балалайка и
                резной наличник. Мы собрали родные с детства образы в коллекцию
                подвесных украшений с тонкими растительными орнаментами.
              </p>
              <p>
                Каждая фигурка создаётся в нашей мастерской как маленькая резная
                вещица: благородная матовая фактура 3D-печати напоминает кость и
                вышивку крестиком, а двухцветный узор вплавлен в саму форму и не
                тускнеет со временем.
              </p>
              <p>
                Украшения лёгкие и выдерживают падение с ветки — в отличие от
                стеклянных, не разбиваются на острые осколки. Высота фигурок —
                8–10 см, подвесы уже входят в комплект.
              </p>
            </div>
          </div>
        </section>
        <section id="faq" className="ny-section" aria-labelledby="faq-title">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="ny-eyebrow">Частые вопросы</p>
              <h2 id="faq-title" className="ny-heading">
                Что спрашивают о коллекции
              </h2>
            </div>
          </div>
          <div className="mt-10 grid gap-3 lg:grid-cols-2">
            {NEW_YEAR_FAQ.map((item) => (
              <details
                key={item.question}
                className="group self-start overflow-hidden rounded-2xl border border-espresso/10 bg-(--ny-paper)"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-espresso transition-colors hover:bg-white/60">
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
        </section>
        <section
          id="delivery"
          className="ny-section"
          aria-labelledby="delivery-title"
        >
          <p className="ny-eyebrow">От нашей мастерской — к вашему празднику</p>
          <h2 id="delivery-title" className="ny-heading">
            Как получить украшения
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              [
                "Выберите набор или свой состав",
                "Начните с готового набора — от небольшой семёрки до «Сказочного терема» на 14 фигурок — или соберите свой состав поштучно. Подарочный футляр-шкатулка с ложементом добавляется одним нажатием.",
              ],
              [
                "Оформите заказ онлайн",
                "На следующем шаге выберите удобный пункт выдачи Ozon — стоимость и точная дата доставки рассчитываются сразу до оплаты.",
              ],
              [
                "Заберите и украсьте ёлку",
                "Изготовим ваш заказ за 2–4 дня и бережно отправим через Ozon Доставку. Уведомление о прибытии придёт в приложение Ozon.",
              ],
            ].map(([title, text], index) => (
              <li key={title}>
                <p className="ny-eyebrow" aria-hidden="true">
                  0{index + 1}
                </p>
                <h3 className="font-serif text-2xl">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-taupe">
                  {text}
                </p>
              </li>
            ))}
          </ol>
          <Link
            href="/offer"
            className="mt-8 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
          >
            Условия заказа и возврата
          </Link>
        </section>
      </main>
      <Footer />
    </>
  );
}
