"use client";

import { CalendarClockIcon } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AddToCartButton } from "@/components/stariva/add-to-cart-button";
import { ContactMasterButton } from "@/components/stariva/contact-master";
import { MadeToOrder } from "@/components/stariva/made-to-order";
import { Stars } from "@/components/stariva/review-card";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { reachGoal, trackProductEvent } from "@/lib/analytics";
import { cartLineKey, useCart } from "@/lib/cart/cart-context";
import { flyToCart } from "@/lib/cart/fly-to-cart";
import { descriptionWithoutLead } from "@/lib/catalog/description-lead";
import { kitFaq, NEW_YEAR_FAQ } from "@/lib/catalog/product-faq";
import type { RatingSummary } from "@/lib/catalog/service";
import type { Category, Product } from "@/lib/catalog/types";
import { newYearCartLine } from "@/lib/commerce/new-year-cart-line";
import { CONTACTS } from "@/lib/contacts";
import {
  IN_STOCK_SHIP_DAYS,
  isKit,
  isPurchasable,
  pluralItems,
  pluralKits,
  shipsFromLabel,
} from "@/lib/in-stock";
import {
  getProductMadeToOrder,
  madeToOrderLeadTime,
} from "@/lib/made-to-order";
import {
  isNewYearProductPurchasable,
  isYearObereg2027Slug,
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  NEW_YEAR_PATH,
  type NewYearSubcategory,
  newYearFigurinesPerItem,
  newYearSubcategoryFor,
  ornamentMeaningForSlug,
  pluralFigurines,
} from "@/lib/new-year";
import { formatPrice, getProductSection, productHref } from "@/lib/products";
import { formatRating, pluralRatings, ratingSourcesLabel } from "@/lib/ratings";
import { ProductGallery } from "./product-gallery";

interface ProductDetailsProps {
  product: Product;
  category: Category;
  categorySlug: string;
  relatedProducts: Product[];
  rating?: RatingSummary | null;
}

// ─── FAQ data per category ────────────────────────────────────────────────────
type FaqEntry = { q: string; a: string }[];

/** Ответы подставляют срок изготовления самого изделия. */
const categoryFaq = (
  leadTime: string,
): Record<string, FaqEntry> & { interior: FaqEntry } => ({
  interior: [
    {
      q: "Из чего сделан абажур?",
      a: "Все изделия создаются из натурального хлопкового шнура без синтетических добавок и химических красителей. Хлопок безопасен для дома и не выделяет вредных веществ при нагреве.",
    },
    {
      q: "Как ухаживать за изделием в технике макраме?",
      a: "Раз в неделю аккуратно смахивайте пыль мягкой щёткой или обдувайте феном на холодном режиме. Пятно убирайте точечно: влажной губкой с каплей мягкого мыла, промокая, а не растирая. Целиком изделие лучше не мочить: шнур садится, а деревянные и металлические детали разбухают и ржавеют. Если без стирки не обойтись, быстро промойте в прохладной воде без замачивания, не выжимайте и сушите горизонтально вдали от батареи.",
    },
    {
      q: "Можно ли заказать нестандартный размер?",
      a: "Да, мы принимаем индивидуальные заказы. Напишите в Telegram или позвоните — обсудим ваши пожелания и рассчитаем стоимость.",
    },
    {
      q: "Как долго ждать заказ?",
      a: `Готовые изделия отправляем в течение 1–3 дней. Изделия на заказ изготавливаются ${leadTime} в зависимости от сложности. Доставка по России через Ozon.`,
    },
  ],
  clothes: [
    {
      q: "Как подобрать размер?",
      a: "Каждую вещь плетём под заказ: выберите стандартный размер или нажмите «Заказать по своим меркам» и укажите рост, обхват груди, талии и бёдер. Мастер проверит мерки и согласует детали до начала работы.",
    },
    {
      q: "Как стирать одежду, сплетённую в технике макраме?",
      a: "Рекомендуем ручную стирку в прохладной воде с мягким средством. Не отжимайте — аккуратно отожмите в полотенце и сушите в расправленном виде горизонтально.",
    },
    {
      q: "Можно ли носить в воде?",
      a: "Изделия из натурального хлопка можно носить на пляже и у бассейна. После контакта с морской водой или хлором прополощите в пресной воде и высушите.",
    },
    {
      q: "Можно ли выбрать другой цвет?",
      a: `Да. Любую модель сплетём в другом цвете шнура — выберите оттенок в карточке товара, точный цвет согласуем перед плетением. Изготовление занимает ${leadTime}.`,
    },
  ],
  bags: [
    {
      q: "Насколько прочна сумка в технике макраме?",
      a: "Хлопковый шнур очень прочный — авоськи выдерживают до 5–7 кг. Изделия рассчитаны на ежедневное использование и служат годами при правильном уходе.",
    },
    {
      q: "Как ухаживать за сумкой?",
      a: "Стирайте вручную в тёплой воде с мягким мылом. Сушите в расправленном виде, избегая прямых солнечных лучей. Не используйте стиральную машину.",
    },
    {
      q: "Можно ли заказать нестандартный размер?",
      a: "Да, принимаем индивидуальные заказы на сумки любого размера и формы. Напишите нам в Telegram.",
    },
    {
      q: "Как быстро доставят заказ?",
      a: "Готовые изделия отправляем в течение 1–3 дней через Ozon. Доставка по всей России.",
    },
  ],
});

interface Spec {
  label: string;
  value: string;
}

/** Строки блока «Характеристики»: показываем только то, что заполнено. */
function productSpecs(product: Product, categorySlug: string): Spec[] {
  const specs: Spec[] = [];
  if (product.material) {
    specs.push({ label: "Материал", value: product.material });
  }
  if (product.color) specs.push({ label: "Цвет", value: product.color });
  if (product.dimensions) {
    // У набора в этом поле и размер будущего изделия, и размер коробки
    specs.push({
      label: isKit(product) ? "Размеры" : "Размеры изделия",
      value: product.dimensions,
    });
  }
  // У интерьера и сумок «размеры» в базе — это габариты, а не размерная сетка
  if (categorySlug === "clothes" && product.sizes?.length) {
    specs.push({ label: "Размеры", value: product.sizes.join(", ") });
  }
  if (product.careInstructions) {
    specs.push({ label: "Уход", value: product.careInstructions });
  }
  return specs;
}

/**
 * Покупка сезонного новогоднего изделия: печать за 1–2 дня и оплата на сайте,
 * без заявки мастеру, мерок и предоплаты. Отдельные фигурки уходят
 * в конфигуратор набора, наборы и футляры кладутся в корзину сразу.
 */
function NewYearPurchasePanel({
  product,
  subcategory,
}: {
  product: Product;
  subcategory: NewYearSubcategory;
}) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const purchasable = isNewYearProductPurchasable(product);

  if (subcategory === "ornaments" && !isYearObereg2027Slug(product.slug)) {
    const meaning = ornamentMeaningForSlug(product.slug);
    return (
      <div className="mb-8 rounded-xl border border-espresso/8 bg-sand p-5">
        <div className="flex items-center gap-2 label-caps text-[11px] text-terracotta mb-2">
          <span className="size-1.5 rounded-full bg-terracotta" />
          Новогодняя коллекция · изготовим за 1–2 дня
        </div>
        {meaning && (
          <p className="text-espresso text-[13px] font-medium leading-snug mb-2">
            {meaning}
          </p>
        )}
        <p className="text-taupe text-[13px] leading-relaxed mb-5">
          Отдельные фигурки печатаем партиями — минимальный заказ{" "}
          {MIN_NEW_YEAR_ORNAMENT_QUANTITY} штук. Соберите свой набор в
          конфигураторе: разные образы или парные игрушки, эта фигурка уже будет
          внутри.
        </p>
        {purchasable ? (
          <Button
            asChild
            className="w-full bg-terracotta hover:bg-espresso text-white py-3.5 h-auto rounded-2xl transition-colors label-caps"
          >
            <Link
              href={`${NEW_YEAR_PATH}?ornament=${product.slug}#configurator`}
            >
              Собрать набор с этой фигуркой
            </Link>
          </Button>
        ) : (
          <p className="text-taupe text-[13px]">Скоро появится в продаже.</p>
        )}
      </div>
    );
  }

  // Футляр без фигурок не оформить: минимум заказа считается по фигуркам,
  // поэтому ведём в конфигуратор, где футляр подбирается под состав.
  if (subcategory === "gift_boxes") {
    return (
      <div className="mb-8 rounded-xl border border-espresso/8 bg-sand p-5">
        <div className="flex items-center gap-2 label-caps text-[11px] text-terracotta mb-2">
          <span className="size-1.5 rounded-full bg-terracotta" />
          Новогодняя коллекция · изготовим за 1–2 дня
        </div>
        <p className="text-taupe text-[13px] leading-relaxed mb-5">
          Футляр продаётся вместе с фигурками — минимальный заказ{" "}
          {MIN_NEW_YEAR_ORNAMENT_QUANTITY} штук. Выберите готовый набор или
          соберите свой в конфигураторе и добавьте подарочный футляр.
        </p>
        {purchasable ? (
          <Button
            asChild
            className="w-full bg-terracotta hover:bg-espresso text-white py-3.5 h-auto rounded-2xl transition-colors label-caps"
          >
            <Link href={`${NEW_YEAR_PATH}#configurator`}>
              Собрать набор в футляре
            </Link>
          </Button>
        ) : (
          <p className="text-taupe text-[13px]">Скоро появится в продаже.</p>
        )}
      </div>
    );
  }

  const figurines =
    subcategory === "ornament_sets" ? newYearFigurinesPerItem(product.slug) : 0;
  const yearObereg = isYearObereg2027Slug(product.slug);

  return (
    <div className="mb-8 rounded-xl border border-espresso/8 bg-sand p-5">
      <div className="flex items-center gap-2 label-caps text-[11px] text-terracotta mb-2">
        <span className="size-1.5 rounded-full bg-terracotta" />
        Новогодняя коллекция · изготовим за 1–2 дня
      </div>
      <p className="text-taupe text-[13px] leading-relaxed mb-5">
        {yearObereg
          ? "Большая подвеска-сувенир года со шнурком и карточкой. Можно купить отдельно, а вместе с новогодним набором она стоит на 25% дешевле, а 6 декабря, в день Козы, — вдвое: скидка посчитается в корзине автоматически. "
          : figurines > 0
            ? `${figurines} ${pluralFigurines(figurines)} с подвесами в комплекте. `
            : ""}
        Оплата на сайте — без звонков и согласований, доставка в пункт выдачи
        Ozon рассчитывается при оформлении.
        {!yearObereg &&
          " Подарочный футляр-шкатулка добавляется в конфигураторе коллекции."}
      </p>
      {purchasable ? (
        <>
          <Button
            type="button"
            onClick={(event) => {
              const line = newYearCartLine(product);
              flyToCart({
                trigger: event.currentTarget,
                item: {
                  lineKey: cartLineKey(line),
                  name: line.name,
                  image: line.image,
                  price: line.price,
                },
              });
              add(line);
              trackProductEvent("add", [
                {
                  id: product.slug,
                  name: product.name,
                  price: product.price,
                  quantity: 1,
                  category: product.category,
                },
              ]);
              reachGoal("add_to_cart", { product_id: product.slug });
              setAdded(true);
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => setAdded(false), 1800);
            }}
            className="w-full bg-terracotta hover:bg-espresso text-white py-3.5 h-auto rounded-2xl transition-colors label-caps"
          >
            {added
              ? "Добавлено в корзину"
              : `В корзину · ${formatPrice(product.price)}`}
          </Button>
          <p className="mt-3 text-center text-[13px] text-taupe">
            Нужен подарочный футляр?{" "}
            <Link
              href={`${NEW_YEAR_PATH}#configurator`}
              className="text-espresso underline underline-offset-4 decoration-espresso/25 hover:text-terracotta transition-colors"
            >
              Собрать в конфигураторе
            </Link>
          </p>
        </>
      ) : (
        <p className="text-taupe text-[13px]">Скоро появится в продаже.</p>
      )}
    </div>
  );
}

/** Displays product details and links the rating to the reviews section. */
export function ProductDetails({
  product,
  category,
  categorySlug,
  relatedProducts,
  rating,
}: ProductDetailsProps) {
  const faq = categoryFaq(madeToOrderLeadTime(product));
  // Набор покупатель плетёт сам: тексты про готовое изделие ему не подходят
  const kit = isKit(product);
  // Новогодние фигурки печатаются, а не плетутся: тексты про шнур, мерки
  // и абажуры им не подходят, как и заявка с предоплатой.
  // Старые сезонные товары ещё лежат в planters — узнаём их по slug.
  const newYearSubcategory = newYearSubcategoryFor(product) ?? null;
  // Покупать можно сразу, но отправляем с даты: вместо «1–2 дня» пишем её
  const shipsFrom = shipsFromLabel(product.slug);
  const faqItems = kit
    ? kitFaq(isPurchasable(product) ? shipsFrom : null).map(
        ({ question, answer }) => ({
          q: question,
          a: answer,
        }),
      )
    : newYearSubcategory
      ? NEW_YEAR_FAQ.map(({ question, answer }) => ({
          q: question,
          a: answer,
        }))
      : (faq[categorySlug] ?? faq.interior);
  // Два независимых способа купить: готовое со склада и сплести под заказ.
  // Одежду готовой не продаём — только на заказ
  const readyToShip = isPurchasable(product);
  const madeToOrder = newYearSubcategory
    ? null
    : getProductMadeToOrder(product);
  const productUrl = `https://stariva.ru/catalog/${categorySlug}/${product.slug}`;
  // Бейдж не должен обещать хлопок там, где шнур полиэфирный или пряжа шерстяная.
  // Материал не задан вовсе (печатные новогодние украшения) — бейдж не показываем.
  const materialBadge =
    product.material === undefined
      ? null
      : product.material.length <= 28
        ? product.material
        : "Натуральные материалы";
  const specs = productSpecs(product, categorySlug);
  const section = getProductSection(category, product.subcategory);

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-parchment">
      {/* Breadcrumb */}
      <section className="pt-28 pb-4 px-4">
        <div className="max-w-6xl mx-auto">
          <Breadcrumb>
            <BreadcrumbList className="text-sm text-taupe">
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link
                    href="/catalog"
                    className="hover:text-espresso transition-colors"
                  >
                    Каталог
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator>/</BreadcrumbSeparator>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link
                    href={section.href}
                    className="hover:text-espresso transition-colors"
                  >
                    {section.name}
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator>/</BreadcrumbSeparator>
              <BreadcrumbItem>
                <BreadcrumbPage className="text-espresso">
                  {product.name}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </div>
      </section>

      {/* Product Section */}
      <section className="pb-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12" data-cart-fly-scope>
            {/* Gallery */}
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
              className="min-w-0"
            >
              <ProductGallery
                images={product.images}
                name={product.name}
                badge={
                  product.oldPrice && (
                    <span className="absolute top-6 left-6 bg-terracotta text-white label-caps px-4 py-2 rounded-full">
                      Скидка{" "}
                      {Math.round((1 - product.price / product.oldPrice) * 100)}
                      %
                    </span>
                  )
                }
              />
            </motion.div>

            {/* Info */}
            <motion.div
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="flex flex-col"
            >
              <span className="label-caps text-terracotta mb-2">
                {
                  category.subcategories.find(
                    (s) => s.slug === product.subcategory,
                  )?.name
                }
              </span>

              <h1 className="font-serif text-3xl md:text-4xl text-espresso mb-4">
                {product.name}
              </h1>

              {rating && (
                <a
                  href="#reviews"
                  className="group inline-flex items-center gap-2 self-start mb-4 text-sm"
                >
                  <Stars rating={rating.average} />
                  <span className="text-espresso font-medium tabular-nums">
                    {formatRating(rating.average)}
                  </span>
                  <span className="text-taupe underline underline-offset-4 decoration-taupe/40 group-hover:text-terracotta group-hover:decoration-terracotta transition-colors">
                    {rating.count} {pluralRatings(rating.count)}{" "}
                    {ratingSourcesLabel(rating.sources)}
                  </span>
                </a>
              )}

              <div className="flex items-baseline gap-3 mb-2">
                <span className="font-serif text-3xl text-espresso">
                  {formatPrice(product.price)}
                </span>
                {product.oldPrice && (
                  <span className="text-taupe line-through text-xl">
                    {formatPrice(product.oldPrice)}
                  </span>
                )}
              </div>

              {/* Trust signals */}
              <div className="flex flex-wrap items-center gap-3 mb-6">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-sage label-caps">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 6.5l2.5 2.5 5.5-5.5"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {kit ? "Всё для плетения в коробке" : "Ручная работа"}
                </span>
                {materialBadge && (
                  <>
                    <span className="w-px h-3 bg-espresso/15" />
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-sage label-caps">
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M2 6.5l2.5 2.5 5.5-5.5"
                          stroke="currentColor"
                          strokeWidth="1.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      {materialBadge}
                    </span>
                  </>
                )}
                <span className="w-px h-3 bg-espresso/15" />
                <span className="inline-flex items-center gap-1.5 text-[11px] text-sage label-caps">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 6.5l2.5 2.5 5.5-5.5"
                      stroke="currentColor"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Доставка по России
                </span>
              </div>

              <p className="text-dark-grey leading-relaxed mb-8">
                {product.shortDescription}
              </p>

              {kit && product.highlights && (
                <ul className="-mt-3 mb-8 space-y-2 text-sm text-espresso">
                  {product.highlights.map((highlight) => (
                    <li key={highlight} className="flex gap-2.5 leading-snug">
                      <span className="mt-1.75 size-1.5 shrink-0 rounded-full bg-sage" />
                      {highlight}
                    </li>
                  ))}
                </ul>
              )}

              {readyToShip && (
                <div className="mb-4 rounded-xl border border-sage/30 bg-sage/5 p-5">
                  <div className="flex items-center gap-2 label-caps text-[11px] text-sage mb-2">
                    <span className="size-1.5 rounded-full bg-sage" />В наличии
                    {!shipsFrom && <> · отправим за {IN_STOCK_SHIP_DAYS}</>}
                  </div>
                  <h2 className="font-serif text-xl text-espresso mb-1.5">
                    {kit ? "Набор для плетения" : "Готовое изделие"}
                  </h2>
                  {shipsFrom && (
                    <div
                      role="note"
                      className="mb-3 flex items-center gap-3 rounded-lg border border-terracotta/40 bg-terracotta/10 px-4 py-3"
                    >
                      <CalendarClockIcon
                        className="size-6 shrink-0 text-terracotta"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <p className="leading-tight">
                        <span className="block text-base font-semibold text-espresso">
                          Отправка с {shipsFrom}
                        </span>
                        <span className="block text-[13px] text-taupe">
                          Заказать и оплатить можно уже сейчас
                        </span>
                      </p>
                    </div>
                  )}
                  {kit ? (
                    <p className="text-taupe text-[13px] leading-relaxed mb-5">
                      {product.stockAvailable === 1
                        ? "Остался один набор"
                        : `В наличии ${product.stockAvailable} ${pluralKits(product.stockAvailable)}`}
                      . Изделие плетёте сами по видеоуроку. Доступ к уроку
                      придёт на почту сразу после оплаты, а коробку с
                      материалами привезёт Ozon.
                    </p>
                  ) : (
                    <p className="text-taupe text-[13px] leading-relaxed mb-5">
                      {product.stockAvailable === 1
                        ? "Осталось одно изделие"
                        : `Готово ${product.stockAvailable} ${pluralItems(product.stockAvailable)}`}{" "}
                      — уже сплетено, точно как на фото. Оплата на сайте,
                      доставка Ozon.
                    </p>
                  )}
                  <AddToCartButton
                    product={product}
                    label={
                      kit
                        ? `Купить набор · ${formatPrice(product.price)}`
                        : "Купить готовое"
                    }
                  />
                </div>
              )}

              {readyToShip && madeToOrder && (
                <div className="flex items-center gap-3 mb-4 label-caps text-[11px] text-taupe">
                  <span className="h-px flex-1 bg-espresso/10" />
                  или сплетём под вас
                  <span className="h-px flex-1 bg-espresso/10" />
                </div>
              )}

              {!readyToShip && !madeToOrder && !newYearSubcategory && (
                <div className="mb-4 rounded-xl border border-espresso/8 bg-sand p-5">
                  <p className="label-caps text-[11px] text-taupe mb-1.5">
                    Нет в наличии
                  </p>
                  <p className="text-taupe text-[13px] leading-relaxed">
                    {kit
                      ? "Наборы сейчас закончились. Напишите мастеру — подскажем, когда появятся."
                      : "Это изделие сейчас закончилось. Напишите мастеру — подскажем, когда появится, или подберём похожее."}
                  </p>
                </div>
              )}

              {newYearSubcategory ? (
                <NewYearPurchasePanel
                  product={product}
                  subcategory={newYearSubcategory}
                />
              ) : madeToOrder ? (
                <MadeToOrder
                  product={product}
                  config={madeToOrder}
                  productUrl={productUrl}
                />
              ) : (
                product.dimensions && (
                  <div className="flex flex-col items-center text-center p-4 bg-sand rounded-xl border border-espresso/6 mb-8">
                    <span className="label-caps text-[11px] text-taupe mb-1">
                      Размеры
                    </span>
                    <span className="text-espresso text-[12px] leading-snug">
                      {product.dimensions}
                    </span>
                  </div>
                )
              )}

              {/* CTA Buttons */}
              <div className="space-y-3 mt-auto">
                {!readyToShip && !newYearSubcategory && (
                  <Button
                    asChild
                    className="flex items-center justify-center gap-2 w-full bg-espresso hover:bg-terracotta text-white py-4 h-auto rounded-2xl transition-colors label-caps"
                  >
                    <ContactMasterButton
                      source="product"
                      message={`Здравствуйте, Ольга! Интересует «${product.name}».`}
                      withPageLink
                    >
                      Написать мастеру
                    </ContactMasterButton>
                  </Button>
                )}

                {/* Набор покупают без разговора: вместо звонка — вопрос в мессенджере */}
                {kit && readyToShip && (
                  <p className="text-center text-[13px] text-taupe">
                    Остались вопросы?{" "}
                    <ContactMasterButton
                      source="product"
                      message={`Здравствуйте, Ольга! Вопрос про «${product.name}».`}
                      withPageLink
                      className="text-espresso underline underline-offset-4 decoration-espresso/25 hover:text-terracotta hover:decoration-terracotta transition-colors"
                    >
                      Напишите мне
                    </ContactMasterButton>
                  </p>
                )}

                {!(kit && readyToShip) && (
                  <Button
                    asChild
                    variant="outline"
                    className="flex items-center justify-center gap-2 w-full border-espresso/20 text-espresso hover:bg-espresso hover:text-parchment py-3 h-auto rounded-2xl transition-colors label-caps"
                  >
                    <a href={CONTACTS.phoneHref}>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M4.5 5.5c0-1 .8-2 1.8-2h2c.5 0 .9.3 1 .8l.7 2.5c.2.6-.1 1.2-.6 1.5l-1.2.7c1 2.3 2.8 4.1 5.1 5.1l.7-1.2c.3-.5.9-.8 1.5-.6l2.5.7c.5.1.8.5.8 1v2c0 1-1 1.8-2 1.8C9.7 17.8 6.2 14.3 4.5 5.5Z"
                          stroke="currentColor"
                          strokeWidth="1.3"
                          strokeLinejoin="round"
                        />
                      </svg>
                      Позвонить
                    </a>
                  </Button>
                )}

                {/* Delivery info */}
                <div className="flex items-center justify-center gap-4 pt-1">
                  <span className="flex items-center gap-1.5 text-[11px] text-taupe label-caps">
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="3"
                        y="7"
                        width="12"
                        height="10"
                        rx="1"
                        stroke="currentColor"
                        strokeWidth="1.3"
                      />
                      <path
                        d="M15 11h3.5l2.5 3v3h-6"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="7.5"
                        cy="17"
                        r="2"
                        stroke="currentColor"
                        strokeWidth="1.3"
                      />
                      <circle
                        cx="17.5"
                        cy="17"
                        r="2"
                        stroke="currentColor"
                        strokeWidth="1.3"
                      />
                    </svg>
                    Доставка по России
                  </span>
                  <span className="w-px h-3 bg-espresso/15" />
                  <span className="flex items-center gap-1.5 text-[11px] text-taupe label-caps">
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M12 2L9.1 8.6 2 9.2l5.4 4.7-1.6 7L12 17.4l6.2 3.5-1.6-7L22 9.2l-7.1-.6L12 2Z"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinejoin="round"
                      />
                    </svg>
                    С 2018 года
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Description */}
      <section className="pb-12 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-3xl">
            <h2 className="font-serif text-2xl text-espresso mb-6">Описание</h2>
            {specs.length > 0 && (
              <dl className="mb-8 grid gap-px overflow-hidden rounded-xl border border-espresso/10 bg-espresso/10 sm:grid-cols-2">
                {specs.map(({ label, value }) => (
                  <div key={label} className="bg-parchment px-5 py-3.5">
                    <dt className="label-caps text-[11px] text-taupe mb-1">
                      {label}
                    </dt>
                    <dd className="text-espresso text-sm leading-snug">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div
              className="product-description text-dark-grey"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: описание очищено на сервере (lib/catalog/sanitize-html.ts)
              dangerouslySetInnerHTML={{
                // Первый абзац уже стоит под ценой — не повторяем его
                __html: descriptionWithoutLead(product.description),
              }}
            />
            {product.ideaAuthor && (
              <p className="mt-6 border-t border-espresso/10 pt-4 text-xs text-taupe">
                Автор идеи — {product.ideaAuthor}.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="pb-16 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-3xl">
            <h2 className="font-serif text-2xl text-espresso mb-6">
              Частые вопросы
            </h2>
            <div className="space-y-3">
              {faqItems.map((item) => (
                <details
                  key={item.q}
                  className="group border border-espresso/10 rounded-xl overflow-hidden"
                >
                  <summary className="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer list-none text-espresso hover:bg-sand transition-colors">
                    <span className="text-sm font-medium leading-snug">
                      {item.q}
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
                  <div className="px-5 pb-4 pt-1 text-taupe text-sm leading-relaxed border-t border-espresso/8">
                    {item.a}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="pb-24 px-4 bg-sand">
          <div className="max-w-6xl mx-auto pt-16">
            <div className="flex items-end justify-between mb-10">
              <div>
                <span className="label-caps text-terracotta mb-2 block">
                  Смотрите также
                </span>
                <h2 className="font-serif text-2xl lg:text-3xl text-espresso">
                  Похожие товары
                </h2>
              </div>
              <Link
                href={section.href}
                className="hidden sm:inline-flex items-center gap-1.5 label-caps text-[11px] text-espresso/60 hover:text-terracotta transition-colors"
              >
                Все товары
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 6h8M7 3l3 3-3 3"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </svg>
              </Link>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {relatedProducts.map((p, i) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: 0.08 * i }}
                >
                  <Link
                    href={productHref(p)}
                    className="group block bg-parchment rounded-2xl overflow-hidden border border-espresso/8 hover:shadow-[0_8px_32px_rgba(44,36,27,0.10)] hover:-translate-y-0.5 transition-all duration-300"
                  >
                    <div className="relative aspect-3/4 overflow-hidden bg-sand">
                      <Image
                        src={p.images[0] ?? "/placeholder.jpg"}
                        alt={p.name}
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        unoptimized={(
                          p.images[0] ?? "/placeholder.jpg"
                        ).startsWith("http")}
                      />
                    </div>
                    <div className="p-4">
                      <h3 className="font-serif text-lg text-espresso mb-1 group-hover:text-terracotta transition-colors line-clamp-2">
                        {p.name}
                      </h3>
                      <div className="flex items-center justify-between mt-2">
                        <span className="font-serif text-lg text-espresso">
                          {formatPrice(p.price)}
                        </span>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>

            <div className="mt-8 text-center sm:hidden">
              <Link
                href={section.href}
                className="inline-flex items-center gap-2 label-caps-md px-6 py-3 rounded-full border border-espresso/20 text-espresso hover:bg-espresso hover:text-parchment transition-colors"
              >
                Все товары категории
              </Link>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
