import Image from "next/image";
import Link from "next/link";
import { AddToCartButton } from "@/components/stariva/add-to-cart-button";
import { ContactMasterButton } from "@/components/stariva/contact-master";
import { ItemListJsonLd } from "@/components/stariva/json-ld";
import type { Product } from "@/lib/catalog/types";
import { isCatalogProductBuyable } from "@/lib/commerce/catalog";
import {
  isNewYearProductPurchasable,
  isYearObereg2027Slug,
  NEW_YEAR_PATH,
  type NewYearProductGroups,
  type NewYearSharedOrnamentSpecs,
  newYearDisplayName,
  newYearProductImage,
  newYearProductLeadTime,
  ornamentDetailForSlug,
  ornamentIdForSlug,
  ornamentMeaningForSlug,
  sharedNewYearOrnamentSpecs,
  toNewYearConfiguratorProduct,
} from "@/lib/new-year";
import { formatPrice, productHref } from "@/lib/products";
import { SITE_URL } from "@/lib/site-url";
import { absoluteImageUrl } from "@/lib/workshops-data";
import { NEW_YEAR_PACKAGING } from "./data";
import {
  NewYearConfigurator,
  SelectOrnamentButton,
} from "./new-year-configurator";

function ornamentFulfillmentLabel(
  product: Product | undefined,
  unavailable: boolean,
): string {
  if (isCatalogProductBuyable(product)) return "В наличии · доставка Ozon";
  if (product && isNewYearProductPurchasable(product)) {
    return `Изготовим за ${newYearProductLeadTime(product)} · доставка Ozon`;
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

export function CollectionSection({
  groups,
  unavailable,
}: {
  groups: NewYearProductGroups;
  unavailable: boolean;
}) {
  const yearObereg = groups.ornaments.find((product) =>
    isYearObereg2027Slug(product.slug),
  );
  const smallOrnaments = groups.ornaments.filter(
    (product) => !isYearObereg2027Slug(product.slug),
  );
  const sharedSpecs = sharedNewYearOrnamentSpecs(smallOrnaments);
  const ornamentFulfillments = smallOrnaments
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
          name="Новогодние украшения — «Русская сказка» и «Зимний лес»"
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
      {yearObereg && (
        <section
          id="obereg-2027"
          className="ny-section"
          aria-labelledby="obereg-2027-title"
        >
          <div className="grid overflow-hidden rounded-[2rem] border border-(--ny-accent)/20 bg-(--ny-deep) text-white lg:grid-cols-[1.05fr_0.95fr]">
            <div className="p-7 sm:p-10 lg:p-12">
              <p className="ny-eyebrow text-white/65">Главный сувенир года</p>
              <h2
                id="obereg-2027-title"
                className="mt-3 font-serif text-4xl leading-tight sm:text-5xl"
              >
                Большой оберег «2027» с Красной Козой
              </h2>
              <p className="mt-5 max-w-xl leading-relaxed text-white/78">
                Широкая подвеска с козочкой внутри нуля — не часть маленького
                набора, а самостоятельный знак года для ёлки, двери или подарка.
                В комплекте шнурок и карточка со смыслом. Её можно купить
                отдельно, а вместе с новогодним набором — на 25% дешевле, а 6
                декабря, в день Козы, — вдвое: скидка появится в корзине
                автоматически.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-4">
                {isNewYearProductPurchasable(yearObereg) && (
                  <p className="font-serif text-3xl tabular-nums">
                    {formatPrice(yearObereg.price, yearObereg.currency)}
                  </p>
                )}
                <Link
                  href={productHref(yearObereg)}
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 text-sm font-medium text-(--ny-deep) transition-colors hover:bg-(--ny-paper)"
                >
                  Посмотреть и купить
                </Link>
              </div>
              <p className="mt-4 text-sm text-white/62">
                В заказе не больше трёх штук; первая идёт в подарок к большому
                набору от 14 фигурок.
              </p>
            </div>
            <div className="relative min-h-72 bg-white/8 lg:min-h-full">
              <Image
                src={newYearProductImage(yearObereg)}
                alt="Большая новогодняя подвеска «2027» с Красной Козой"
                fill
                sizes="(max-width: 1024px) 100vw, 45vw"
                className="object-contain p-8"
              />
            </div>
          </div>
        </section>
      )}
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
            ячейками: на 7 фигурок — для небольшой семёрки, на 14 — для «Зимнего
            леса», «Сказочного терема» и больших наборов, собранных поштучно. В
            нём удобно дарить коллекцию без дополнительной упаковки и бережно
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
            {smallOrnaments.length > 0 && (
              <p className="mt-5 max-w-2xl text-taupe">
                Рассмотрите каждый сюжет в деталях. Отметьте любые 7 или больше
                фигурок в «Свой набор» — можно собрать как разные образы, так и
                парные игрушки на ёлку.
              </p>
            )}
          </div>
          {smallOrnaments.length > 0 && hasSharedOverview && (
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
        {smallOrnaments.length > 0 ? (
          <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {smallOrnaments.map((product, index) => {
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
                      "Новогоднее украшение из новогодней коллекции Stariva."}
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
              message="Здравствуйте! Подскажите, как заказать новогодние украшения из коллекций «Русская сказка» и «Зимний лес»."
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
