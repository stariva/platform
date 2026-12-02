"use client";

import {
  CheckIcon,
  GiftIcon,
  MinusIcon,
  PackageIcon,
  PackageOpenIcon,
  PlusIcon,
  ShoppingBagIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { reachGoal, trackProductEvent } from "@/lib/analytics";
import { useCart } from "@/lib/cart/cart-context";
import { flyToCart } from "@/lib/cart/fly-to-cart";
import { MAX_MADE_TO_ORDER_QUANTITY } from "@/lib/commerce/made-to-order-options";
import { newYearObereg2027DiscountKopecks } from "@/lib/commerce/new-year-automatic-offers";
import { newYearCartLine } from "@/lib/commerce/new-year-cart-line";
import {
  accusativeFigurines,
  isNewYearProductPurchasable,
  isYearObereg2027Slug,
  MAX_YEAR_OBEREG_2027_QUANTITY,
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  NEW_YEAR_GIFT_BOX_CAPACITY,
  type NewYearConfiguratorProduct,
  newYearDisplayName,
  newYearFigurinesPerItem,
  newYearGiftBoxCapacity,
  newYearGiftBoxMerchandising,
  newYearProductImage,
  newYearSetHasKoza,
  newYearSetMerchandising,
  ornamentDetailForSlug,
  ornamentIdForSlug,
  ornamentImage,
  ornamentMeaningForSlug,
  ornamentSets,
  ornamentSlug,
  parseOrnamentParam,
  parseOrnamentsParam,
  pluralCells,
  pluralFigurines,
  pluralGiftBoxes,
  sortNewYearSets,
} from "@/lib/new-year";
import { formatPrice, productHref } from "@/lib/products";
import { cn } from "@/lib/utils";

/** «Больше N фигурок» в родительном падеже — для нецелой выгоды в подарок. */
const GENITIVE_FREEBIES: Record<number, string> = {
  1: "одной фигурки",
  2: "двух фигурок",
  3: "трёх фигурок",
  4: "четырёх фигурок",
};

const ADDED_MS = 1800;
const NUDGE_MS = 6000;
const CHARM_TOAST_MS = 5200;
// Составы, которые точно ложатся в реальные футляры на 7 и 14 ячеек —
// без пустых мест. Других размеров футляра у коллекции нет.
const CHARM_TOASTS: Record<number, { title: string; text: string }> = {
  7: {
    title: "Ровно семь!",
    text: "Такой состав точно ляжет в подарочный футляр на 7 ячеек — без единого пустого места",
  },
  14: {
    title: "Полное собрание!",
    text: "14 фигурок — в точности большой футляр: все ячейки займут ваши обереги",
  },
};
const CUSTOM_CHARM_HINT =
  "Соберите свой оберег на 2027 год: выберите фигурки, которые откликаются именно вам. Подарочные футляры рассчитаны ровно на 7 и 14 ячеек.";
const SELECT_ORNAMENT_EVENT = "stariva:select-new-year-ornament";

type Mode = "custom" | "set";

interface NewYearConfiguratorProps {
  ornaments: NewYearConfiguratorProduct[];
  sets: NewYearConfiguratorProduct[];
  boxes: NewYearConfiguratorProduct[];
  catalogUnavailable: boolean;
}

interface SelectedProductEntry {
  product: NewYearConfiguratorProduct;
  quantity: number;
}

type PreviewTile = {
  key: string;
} & (
  | { product: NewYearConfiguratorProduct }
  | { id: Parameters<typeof ornamentImage>[0]; name: string }
);

const purchasable = isNewYearProductPurchasable;

export function SelectOrnamentButton({
  slug,
  name,
}: {
  slug: string;
  name: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        window.dispatchEvent(
          new CustomEvent<{ slug: string }>(SELECT_ORNAMENT_EVENT, {
            detail: { slug },
          }),
        );
      }}
      aria-label={`Добавить фигурку «${name}» в свой набор`}
      className="min-h-11 rounded-md border-espresso/25 px-4 py-3 text-sm text-espresso transition-colors hover:bg-sand"
    >
      В свой набор
    </Button>
  );
}

function stockLabel(product: NewYearConfiguratorProduct): string {
  return purchasable(product) ? "Изготовим за 2–4 дня" : "Скоро появится";
}

function StepLabel({
  n,
  children,
  className,
}: {
  n: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-taupe",
        className,
      )}
    >
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-(--ny-deep) text-[11px] leading-none text-parchment">
        {n}
      </span>
      {children}
    </p>
  );
}

function ModeButton({
  active,
  title,
  text,
  badge,
  featured,
  onClick,
}: {
  active: boolean;
  title: string;
  text: string;
  badge?: string;
  featured?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "min-h-20 rounded-2xl border p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-espresso",
        featured ? "flex-1 sm:flex-[1.18]" : "flex-1 sm:flex-[0.82]",
        active
          ? "border-(--ny-deep) bg-(--ny-deep) text-parchment shadow-[0_18px_44px_-26px_rgba(127,45,38,0.55)]"
          : "border-espresso/12 bg-white/55 text-espresso hover:border-espresso/35 hover:bg-white",
      )}
    >
      <span className="flex flex-wrap items-center gap-2 font-serif text-xl leading-tight">
        {title}
        {badge && (
          <span className="rounded-full bg-(--ny-accent) px-2 py-0.5 font-sans text-[11px] font-medium tracking-normal text-white">
            {badge}
          </span>
        )}
      </span>
      <span
        className={cn(
          "mt-1 block text-sm leading-snug",
          active ? "text-parchment/70" : "text-taupe",
        )}
      >
        {text}
      </span>
    </button>
  );
}

function ProductImage({
  product,
  className,
  sizes,
}: {
  product: NewYearConfiguratorProduct;
  className?: string;
  sizes: string;
}) {
  return (
    <Image
      src={newYearProductImage(product)}
      alt={newYearDisplayName(product)}
      width={360}
      height={360}
      sizes={sizes}
      className={cn("h-auto w-auto max-w-full object-contain", className)}
    />
  );
}

function hasProductVisual(product: NewYearConfiguratorProduct): boolean {
  return newYearProductImage(product) !== "/placeholder.jpg";
}

function OrnamentCard({
  product,
  quantity,
  maxQuantity,
  disabled,
  onSetQuantity,
}: {
  product: NewYearConfiguratorProduct;
  quantity: number;
  maxQuantity: number;
  disabled: boolean;
  onSetQuantity: (next: number) => void;
}) {
  const selected = quantity > 0;
  const displayName = newYearDisplayName(product);
  const meaning = ornamentMeaningForSlug(product.slug);
  const canIncrease = !disabled && quantity < maxQuantity;

  return (
    <div
      className={cn(
        "group relative flex min-h-full flex-col rounded-2xl border p-3 text-left transition-all",
        disabled && "opacity-55",
        selected
          ? "border-(--ny-accent) bg-white shadow-[0_18px_44px_-28px_rgba(165,33,39,0.55)]"
          : "border-espresso/10 bg-white/55 hover:border-espresso/30 hover:bg-white",
      )}
    >
      <button
        type="button"
        aria-pressed={selected}
        disabled={disabled}
        onClick={() => onSetQuantity(selected ? 0 : 1)}
        className="flex flex-1 flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-espresso disabled:cursor-not-allowed"
      >
        <span
          className={cn(
            "absolute right-3 top-3 z-10 flex min-w-7 h-7 items-center justify-center rounded-full border px-1.5 text-xs font-medium tabular-nums transition-colors",
            selected
              ? "border-(--ny-accent) bg-(--ny-accent) text-white"
              : "border-espresso/15 bg-white/85 text-transparent group-hover:border-espresso/30",
          )}
          aria-hidden="true"
        >
          {quantity > 1 ? (
            `×${quantity}`
          ) : (
            <CheckIcon className="size-4" strokeWidth={2.5} />
          )}
        </span>
        <span className="relative grid min-h-36 place-items-center rounded-xl bg-(--ny-paper) p-3 sm:min-h-44">
          <ProductImage
            product={product}
            sizes="(max-width: 640px) 42vw, 180px"
            className="max-h-36 transition-transform duration-300 motion-safe:group-hover:scale-105 sm:max-h-44"
          />
          {ornamentIdForSlug(product.slug) === "koza" && (
            <span className="absolute bottom-2 left-2 rounded-full bg-(--ny-accent) px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
              Символ 2027 года
            </span>
          )}
        </span>
        <span className="mt-4 block font-serif text-xl leading-tight text-espresso">
          {displayName}
        </span>
        {meaning && (
          <span className="mt-1.5 block text-xs font-medium leading-snug text-espresso">
            {meaning}
          </span>
        )}
        <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-taupe">
          {ornamentDetailForSlug(product.slug) ||
            product.shortDescription ||
            "Фигурка из новогодней коллекции."}
        </span>
      </button>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <span className="font-medium text-espresso tabular-nums">
          {formatPrice(product.price, product.currency)}
        </span>
        {selected ? (
          <fieldset
            className="inline-flex items-center rounded-full border border-espresso/15 bg-(--ny-paper)"
            aria-label={`Количество: ${displayName}`}
          >
            <button
              type="button"
              onClick={() => onSetQuantity(quantity - 1)}
              className="flex size-8 items-center justify-center rounded-full text-espresso transition-colors hover:bg-espresso/10"
              aria-label={`Уменьшить количество «${displayName}»`}
            >
              <MinusIcon className="size-3.5" aria-hidden="true" />
            </button>
            <output
              className="min-w-6 text-center text-xs font-medium text-espresso tabular-nums"
              aria-live="polite"
            >
              {quantity}
            </output>
            <button
              type="button"
              disabled={!canIncrease}
              onClick={() => onSetQuantity(quantity + 1)}
              className="flex size-8 items-center justify-center rounded-full text-espresso transition-colors hover:bg-espresso/10 disabled:opacity-30"
              aria-label={`Увеличить количество «${displayName}»`}
            >
              <PlusIcon className="size-3.5" aria-hidden="true" />
            </button>
          </fieldset>
        ) : (
          <span
            className={cn(
              "text-xs",
              purchasable(product)
                ? "text-taupe"
                : "font-medium text-(--ny-accent)",
            )}
          >
            {stockLabel(product)}
          </span>
        )}
      </div>
    </div>
  );
}

function SetCard({
  product,
  ornamentProducts,
  selected,
  disabled,
  featured,
  onSelect,
}: {
  product: NewYearConfiguratorProduct;
  ornamentProducts: NewYearConfiguratorProduct[];
  selected: boolean;
  disabled: boolean;
  /** Главный набор коллекции — занимает всю ширину первого ряда. */
  featured?: boolean;
  onSelect: () => void;
}) {
  const merchandising = newYearSetMerchandising(product, ornamentProducts);
  const displayName =
    merchandising.definition?.name ?? newYearDisplayName(product);
  const compositionNames = merchandising.items
    .map((item) => item.name)
    .join(", ");
  const hasSeparatePrice =
    merchandising.separateTotal !== undefined &&
    merchandising.separateTotal > product.price;
  const unitPrice =
    merchandising.separateTotal !== undefined && merchandising.items.length > 0
      ? merchandising.separateTotal / merchandising.items.length
      : 0;
  const savingsRatio =
    merchandising.savings !== undefined && unitPrice > 0
      ? merchandising.savings / unitPrice
      : 0;
  const freebies = Math.floor(savingsRatio);
  const exactFreebies = Math.abs(savingsRatio - freebies) < 0.01;
  const savingsGift =
    freebies < 1
      ? undefined
      : exactFreebies
        ? freebies === 1
          ? `${merchandising.items.length}-я фигурка в подарок`
          : `${freebies} ${pluralFigurines(freebies)} в подарок`
        : `больше ${GENITIVE_FREEBIES[freebies] ?? `${freebies} фигурок`} в подарок`;

  return (
    <div className={cn("flex flex-col", featured && "md:col-span-2")}>
      <button
        type="button"
        aria-pressed={selected}
        disabled={disabled}
        onClick={onSelect}
        className={cn(
          "group relative flex flex-1 flex-col overflow-hidden rounded-2xl border text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-espresso disabled:cursor-not-allowed disabled:opacity-55",
          selected
            ? "border-(--ny-accent) bg-white shadow-[0_18px_44px_-28px_rgba(165,33,39,0.55)]"
            : "border-espresso/10 bg-white/55 hover:border-espresso/30 hover:bg-white",
        )}
      >
        <span className="relative grid min-h-56 place-items-center bg-(--ny-paper) p-5">
          <ProductImage
            product={product}
            sizes="(max-width: 768px) 88vw, 300px"
            className={cn(
              "max-h-52 transition-transform duration-300 motion-safe:group-hover:scale-105",
              featured && "md:max-h-64",
            )}
          />
          {merchandising.items.length > 0 && (
            <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-espresso shadow-sm">
              {merchandising.items.length}{" "}
              {pluralFigurines(merchandising.items.length)}
            </span>
          )}
          {newYearSetHasKoza(product.slug) && (
            <span className="absolute right-4 top-4 rounded-full bg-(--ny-accent) px-3 py-1 text-xs font-medium text-white shadow-sm">
              С символом 2027 года
            </span>
          )}
        </span>
        <span className="flex flex-1 flex-col p-5">
          <span className="block font-serif text-2xl leading-tight text-espresso">
            Набор «{displayName}»
          </span>
          {merchandising.definition?.meaning && (
            <span className="mt-2 block text-sm font-medium leading-snug text-espresso">
              {merchandising.definition.meaning}
            </span>
          )}
          {(merchandising.definition?.description ||
            product.shortDescription) && (
            <span className="mt-1.5 block text-sm leading-relaxed text-taupe">
              {merchandising.definition?.description ||
                product.shortDescription}
            </span>
          )}
          {compositionNames && (
            <span className="mt-4 block">
              <span className="flex flex-wrap gap-1.5">
                {merchandising.items.map((item) => (
                  <span
                    key={item.id}
                    title={
                      item.meaning
                        ? `${item.name} — ${item.meaning}`
                        : item.name
                    }
                    className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full border border-espresso/10 bg-white shadow-sm"
                  >
                    <Image
                      src={
                        item.product
                          ? newYearProductImage(item.product)
                          : ornamentImage(item.id)
                      }
                      alt={item.name}
                      fill
                      sizes="44px"
                      className="object-contain p-1.5"
                    />
                  </span>
                ))}
              </span>
              <span className="mt-2 block text-xs leading-relaxed text-taupe">
                <span className="font-medium text-espresso">Внутри:</span>{" "}
                {compositionNames}
              </span>
            </span>
          )}
          {merchandising.savings !== undefined && (
            <span className="mt-3 w-fit rounded-full bg-(--ny-accent)/10 px-3 py-1 text-xs font-medium text-(--ny-accent)">
              Выгода {formatPrice(merchandising.savings, product.currency)}
              {savingsGift ? ` — ${savingsGift}` : ""}
            </span>
          )}
          {product.dimensions && (
            <span className="mt-3 block text-xs leading-relaxed text-taupe">
              {product.dimensions}
            </span>
          )}
          <span className="mt-auto flex items-end justify-between gap-3 pt-5">
            <span>
              {hasSeparatePrice && (
                <span className="mb-1 block text-xs text-taupe">
                  <span className="line-through">
                    {formatPrice(
                      merchandising.separateTotal ?? 0,
                      product.currency,
                    )}
                  </span>{" "}
                  по отдельности
                </span>
              )}
              <span className="text-xl font-medium text-espresso">
                {formatPrice(product.price, product.currency)}
              </span>
              <span
                className={cn(
                  "mt-1 block text-xs",
                  purchasable(product)
                    ? "text-taupe"
                    : "font-medium text-(--ny-accent)",
                )}
              >
                {stockLabel(product)}
              </span>
            </span>
            {!disabled && (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  selected
                    ? "border-(--ny-accent) bg-(--ny-accent) text-white"
                    : "border-espresso/25 text-espresso group-hover:border-espresso/50",
                )}
                aria-hidden="true"
              >
                {selected ? (
                  <>
                    <CheckIcon className="size-4" strokeWidth={2.5} />
                    Выбран
                  </>
                ) : (
                  "Выбрать набор"
                )}
              </span>
            )}
          </span>
        </span>
      </button>
      {!merchandising.definition && (
        <Link
          href={productHref(product)}
          aria-label={`Состав набора «${product.name}» в карточке товара`}
          className="mt-2 inline-flex min-h-11 items-center self-start text-sm text-espresso underline underline-offset-4"
        >
          Состав в карточке товара
        </Link>
      )}
    </div>
  );
}

function BoxOption({
  selected,
  title,
  text,
  price,
  product,
  disabled,
  onSelect,
}: {
  selected: boolean;
  title: string;
  text: string;
  price?: number;
  product?: NewYearConfiguratorProduct;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-espresso disabled:cursor-not-allowed disabled:opacity-55",
        selected
          ? "border-(--ny-deep) bg-(--ny-deep) text-parchment"
          : "border-espresso/12 bg-white/60 text-espresso hover:border-espresso/35",
      )}
    >
      <span
        className={cn(
          "flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg",
          selected ? "bg-white/12" : "bg-(--ny-paper)",
        )}
      >
        {product ? (
          hasProductVisual(product) ? (
            <ProductImage
              product={product}
              sizes="48px"
              className="max-h-11 max-w-11"
            />
          ) : (
            <GiftIcon
              className={cn(
                "size-5",
                selected ? "text-parchment" : "text-taupe",
              )}
              aria-hidden="true"
            />
          )
        ) : selected ? (
          <PackageOpenIcon className="size-5" aria-hidden="true" />
        ) : (
          <PackageIcon className="size-5 text-taupe" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium leading-tight">{title}</span>
        <span
          className={cn(
            "mt-1 block text-xs leading-snug",
            selected ? "text-parchment/65" : "text-taupe",
          )}
        >
          {text}
        </span>
      </span>
      {price !== undefined && (
        <span className="shrink-0 text-sm font-medium tabular-nums">
          {price === 0
            ? "0 ₽"
            : `+${formatPrice(price, product?.currency ?? "RUB")}`}
        </span>
      )}
    </button>
  );
}

function Preview({ tiles, limit }: { tiles: PreviewTile[]; limit?: number }) {
  if (tiles.length === 0) {
    return (
      <div
        data-cart-fly-source
        className="grid h-32 place-items-center rounded-2xl border border-dashed border-espresso/15 bg-white/45 text-taupe"
      >
        <GiftIcon className="size-8" strokeWidth={1.4} aria-hidden="true" />
      </div>
    );
  }
  const visibleTiles = limit === undefined ? tiles : tiles.slice(0, limit);
  const remaining = tiles.length - visibleTiles.length;
  return (
    <div
      data-cart-fly-source
      className="grid grid-cols-4 gap-2 rounded-2xl bg-(--ny-paper) p-3"
    >
      {visibleTiles.map((tile) => {
        const name =
          "product" in tile ? newYearDisplayName(tile.product) : tile.name;
        const src =
          "product" in tile
            ? newYearProductImage(tile.product)
            : ornamentImage(tile.id);
        return (
          <span
            key={tile.key}
            className="relative grid aspect-square place-items-center overflow-hidden rounded-xl bg-white/75"
            title={name}
          >
            {src !== "/placeholder.jpg" ? (
              <Image
                src={src}
                alt={name}
                fill
                sizes="72px"
                className="object-contain p-1.5"
              />
            ) : (
              <GiftIcon className="size-5 text-taupe" aria-hidden="true" />
            )}
          </span>
        );
      })}
      {remaining > 0 && (
        <span className="grid aspect-square place-items-center rounded-xl bg-white/75 text-sm font-medium text-taupe">
          +{remaining}
        </span>
      )}
    </div>
  );
}

function EmptyState({ unavailable }: { unavailable: boolean }) {
  return (
    <div className="rounded-2xl border border-dashed border-espresso/20 bg-white/50 p-8 text-center">
      <GiftIcon
        className="mx-auto size-10 text-taupe"
        strokeWidth={1.4}
        aria-hidden="true"
      />
      <h3 className="mt-4 font-serif text-2xl text-espresso">
        {unavailable
          ? "Каталог временно недоступен"
          : "Коллекция скоро появится"}
      </h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-taupe">
        {unavailable
          ? "Не удалось загрузить товары из базы. Обновите страницу через несколько минут."
          : "Когда фигурки, наборы и коробки будут опубликованы в каталоге, здесь появится конфигуратор."}
      </p>
    </div>
  );
}

export function NewYearConfigurator({
  ornaments,
  sets,
  boxes,
  catalogUnavailable,
}: NewYearConfiguratorProps) {
  const { add, items } = useCart();
  const yearObereg = useMemo(
    () => ornaments.find((product) => isYearObereg2027Slug(product.slug)),
    [ornaments],
  );
  const smallOrnaments = useMemo(
    () => ornaments.filter((product) => !isYearObereg2027Slug(product.slug)),
    [ornaments],
  );
  // «Сказочный терем» первым: у него наибольшая выгода, он и выбран по умолчанию.
  const orderedSets = sortNewYearSets(sets);
  const [mode, setMode] = useState<Mode>(sets.length > 0 ? "set" : "custom");
  const [selectedQuantities, setSelectedQuantities] = useState<
    Record<string, number>
  >({});
  const [selectedSetSlug, setSelectedSetSlug] = useState<string | null>(
    orderedSets.find(purchasable)?.slug ?? orderedSets[0]?.slug ?? null,
  );
  const [yearOberegSelected, setYearOberegSelected] = useState(false);
  const [giftBox, setGiftBox] = useState(false);
  const [added, setAdded] = useState(false);
  const [nudge, setNudge] = useState<string | null>(null);
  const [charmMilestone, setCharmMilestone] = useState<number | null>(null);
  const [selectionAnnouncement, setSelectionAnnouncement] = useState({
    version: 0,
    text: "",
  });
  const [sectionInView, setSectionInView] = useState(false);
  const [summaryInView, setSummaryInView] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const nudgeTimer = useRef<number | undefined>(undefined);
  const charmTimer = useRef<number | undefined>(undefined);
  const previousCustomCount = useRef(0);
  const sectionRef = useRef<HTMLElement | null>(null);
  const summaryRef = useRef<HTMLDivElement | null>(null);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(nudgeTimer.current);
      window.clearTimeout(charmTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const section = sectionRef.current;
    if (!section) return;
    const sectionObserver = new IntersectionObserver(
      (entries) => setSectionInView(entries[0]?.isIntersecting ?? false),
      { threshold: 0 },
    );
    sectionObserver.observe(section);
    const summary = summaryRef.current;
    let summaryObserver: IntersectionObserver | undefined;
    if (summary) {
      summaryObserver = new IntersectionObserver(
        (entries) => setSummaryInView(entries[0]?.isIntersecting ?? false),
        { threshold: 0 },
      );
      summaryObserver.observe(summary);
    }
    return () => {
      sectionObserver.disconnect();
      summaryObserver?.disconnect();
    };
  }, []);

  const quantityInCart = useCallback(
    (slug: string) =>
      items.find(
        (item) =>
          item.fulfillmentType === "made_to_order" &&
          item.instantMadeToOrder === true &&
          item.productSlug === slug,
      )?.quantity ?? 0,
    [items],
  );

  const setOrnamentQuantity = useCallback(
    (slug: string, nextQuantity: number) => {
      const product = smallOrnaments.find((item) => item.slug === slug);
      if (!product || !purchasable(product)) return;
      const available = Math.max(
        0,
        MAX_MADE_TO_ORDER_QUANTITY - quantityInCart(slug),
      );
      const clamped = Math.min(
        Math.max(Math.trunc(nextQuantity), 0),
        available,
      );
      setSelectedQuantities((current) => {
        if (clamped <= 0) {
          const { [slug]: _removed, ...rest } = current;
          return rest;
        }
        return { ...current, [slug]: clamped };
      });
    },
    [smallOrnaments, quantityInCart],
  );

  useEffect(() => {
    const onSelectOrnament = (event: Event) => {
      const slug = (event as CustomEvent<{ slug?: string }>).detail?.slug;
      if (!slug) return;
      const product = smallOrnaments.find((item) => item.slug === slug);
      if (!product || !purchasable(product)) return;
      const available = MAX_MADE_TO_ORDER_QUANTITY - quantityInCart(slug);
      const next = (selectedQuantities[slug] ?? 0) + 1;
      if (next > available) return;
      setMode("custom");
      setSelectedQuantities((current) => ({ ...current, [slug]: next }));
      const name = newYearDisplayName(product);
      setSelectionAnnouncement(({ version }) => ({
        version: version + 1,
        text: `«${name}» — в вашем наборе, количество: ${next}`,
      }));
      setNudge(name);
      window.clearTimeout(nudgeTimer.current);
      nudgeTimer.current = window.setTimeout(() => setNudge(null), NUDGE_MS);
    };
    window.addEventListener(SELECT_ORNAMENT_EVENT, onSelectOrnament);
    return () =>
      window.removeEventListener(SELECT_ORNAMENT_EVENT, onSelectOrnament);
  }, [smallOrnaments, quantityInCart, selectedQuantities]);

  // Ссылка «Собрать набор с этой фигуркой» с карточки товара:
  // /novogodnie-ukrasheniya?ornament=<slug>#configurator
  // Персональная подборка из игры «Оберег на 2027 год» передаёт сразу
  // несколько фигурок: ?ornaments=<slug>,<slug>,...
  const preselectApplied = useRef(false);
  useEffect(() => {
    if (preselectApplied.current) return;
    preselectApplied.current = true;
    const params = new URLSearchParams(window.location.search);
    const singleSlug = parseOrnamentParam(params.get("ornament"));
    const slugs = [
      ...parseOrnamentsParam(params.get("ornaments")),
      ...(singleSlug ? [singleSlug] : []),
    ];
    if (slugs.length === 0) return;
    const additions = new Map<string, number>();
    for (const slug of slugs) {
      const product = smallOrnaments.find(
        (item) => item.slug === slug && purchasable(item),
      );
      if (product) {
        additions.set(product.slug, (additions.get(product.slug) ?? 0) + 1);
      }
    }
    if (additions.size === 0) return;
    setMode("custom");
    setSelectedQuantities((current) => {
      const next = { ...current };
      for (const [slug, count] of additions) {
        next[slug] = (next[slug] ?? 0) + count;
      }
      return next;
    });
    const count = [...additions.values()].reduce((sum, item) => sum + item, 0);
    const firstSlug = [...additions.keys()][0];
    const firstProduct = smallOrnaments.find((item) => item.slug === firstSlug);
    const firstName = firstProduct ? newYearDisplayName(firstProduct) : "";
    setSelectionAnnouncement(({ version }) => ({
      version: version + 1,
      text:
        count > 1
          ? `Персональная подборка в вашем наборе — ${count} ${pluralFigurines(count)}`
          : `«${firstName}» — в вашем наборе, количество: 1`,
    }));
  }, [smallOrnaments]);

  const selectedOrnamentEntries = useMemo<SelectedProductEntry[]>(() => {
    const bySlug = new Map(
      smallOrnaments.map((product) => [product.slug, product]),
    );
    return Object.entries(selectedQuantities).flatMap(([slug, quantity]) => {
      const product = bySlug.get(slug);
      return product && quantity > 0 ? [{ product, quantity }] : [];
    });
  }, [smallOrnaments, selectedQuantities]);

  const selectedCustomFigurinesCount = useMemo(
    () =>
      selectedOrnamentEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [selectedOrnamentEntries],
  );

  useEffect(() => {
    const previousCount = previousCustomCount.current;
    previousCustomCount.current = selectedCustomFigurinesCount;
    if (
      mode !== "custom" ||
      selectedCustomFigurinesCount <= previousCount ||
      !(selectedCustomFigurinesCount in CHARM_TOASTS)
    ) {
      return;
    }
    if (selectedCustomFigurinesCount === MIN_NEW_YEAR_ORNAMENT_QUANTITY) {
      reachGoal("ny_custom_minimum_reached", {
        count: selectedCustomFigurinesCount,
      });
    }
    setCharmMilestone(selectedCustomFigurinesCount);
    window.clearTimeout(charmTimer.current);
    charmTimer.current = window.setTimeout(
      () => setCharmMilestone(null),
      CHARM_TOAST_MS,
    );
  }, [mode, selectedCustomFigurinesCount]);

  const maxSetSavings = useMemo(() => {
    let max = 0;
    let currency = "RUB";
    for (const set of sets) {
      const { savings } = newYearSetMerchandising(set, ornaments);
      if (savings !== undefined && savings > max) {
        max = savings;
        currency = set.currency;
      }
    }
    return max > 0 ? formatPrice(max, currency) : undefined;
  }, [sets, ornaments]);

  const customOrnamentPrice = useMemo(() => {
    const priced = smallOrnaments.filter(purchasable);
    if (priced.length === 0) return "по 108 ₽";
    const cheapest = priced.reduce((min, item) =>
      item.price < min.price ? item : min,
    );
    const label = formatPrice(cheapest.price, cheapest.currency);
    const uniform = priced.every(
      (item) => formatPrice(item.price, item.currency) === label,
    );
    return `${uniform ? "по" : "от"} ${label}`;
  }, [smallOrnaments]);

  const selectedSet = sets.find((product) => product.slug === selectedSetSlug);
  const selectedSetMerchandising = useMemo(
    () =>
      selectedSet ? newYearSetMerchandising(selectedSet, ornaments) : undefined,
    [selectedSet, ornaments],
  );
  const mainEntries: SelectedProductEntry[] =
    mode === "custom"
      ? selectedOrnamentEntries
      : selectedSet
        ? [{ product: selectedSet, quantity: 1 }]
        : [];
  const selectedFigurinesCount =
    mode === "custom"
      ? selectedCustomFigurinesCount
      : selectedSet
        ? newYearFigurinesPerItem(selectedSet.slug)
        : 0;

  // Футляр подбирается автоматически под размер состава: самый маленький,
  // в который фигурки помещаются, иначе самый большой из доступных.
  const fittingBox = useMemo(() => {
    const sorted = boxes
      .filter(purchasable)
      .sort(
        (a, b) =>
          newYearGiftBoxCapacity(a.slug) - newYearGiftBoxCapacity(b.slug),
      );
    return (
      sorted.find(
        (box) => newYearGiftBoxCapacity(box.slug) >= selectedFigurinesCount,
      ) ?? sorted[sorted.length - 1]
    );
  }, [boxes, selectedFigurinesCount]);

  const selectedBox = giftBox ? fittingBox : undefined;
  const selectedBoxCapacity = selectedBox
    ? newYearGiftBoxCapacity(selectedBox.slug)
    : NEW_YEAR_GIFT_BOX_CAPACITY;
  const boxesNeeded = selectedBox
    ? Math.max(1, Math.ceil(selectedFigurinesCount / selectedBoxCapacity))
    : 1;
  // Пустые места в подобранном футляре: честно показываем их, а не обещаем
  // «идеальную» укладку составов, которым ячеек не хватает или много.
  const freeCells = selectedBox
    ? Math.max(0, boxesNeeded * selectedBoxCapacity - selectedFigurinesCount)
    : 0;
  const yearOberegEntry: SelectedProductEntry[] =
    yearObereg && yearOberegSelected && mainEntries.length > 0
      ? [{ product: yearObereg, quantity: 1 }]
      : [];
  const entriesToAdd: SelectedProductEntry[] = [
    ...mainEntries,
    ...yearOberegEntry,
    ...(selectedBox ? [{ product: selectedBox, quantity: boxesNeeded }] : []),
  ];
  // Корзина даёт скидку на один оберег за заказ — считаем её с учётом того, что уже лежит в корзине.
  const instantCartItems = items.filter(
    (item) =>
      item.fulfillmentType === "made_to_order" &&
      item.instantMadeToOrder === true,
  );
  const obereg2027DiscountWith = (entries: SelectedProductEntry[]) =>
    newYearObereg2027DiscountKopecks([
      ...instantCartItems,
      ...entries.map(({ product, quantity }) => ({
        ...newYearCartLine(product),
        quantity,
      })),
    ]);
  const discountWithSelection = obereg2027DiscountWith(entriesToAdd);
  /** На сколько изменится скидка всего заказа после добавления. */
  const yearOberegDiscountKopecks = Math.max(
    0,
    discountWithSelection - obereg2027DiscountWith([]),
  );
  /** Сколько экономит именно этот оберег по сравнению с тем же добавлением без него. */
  const yearOberegCardDiscountKopecks = Math.max(
    0,
    discountWithSelection -
      obereg2027DiscountWith(
        entriesToAdd.filter(
          ({ product }) => !isYearObereg2027Slug(product.slug),
        ),
      ),
  );

  const previewTiles = useMemo<PreviewTile[]>(() => {
    const tiles: PreviewTile[] =
      mode === "custom"
        ? selectedOrnamentEntries.flatMap(({ product, quantity }) =>
            Array.from({ length: quantity }, (_, index) => ({
              key: `${product.slug}-${index}`,
              product,
            })),
          )
        : selectedSet && selectedSetMerchandising
          ? selectedSetMerchandising.items.length > 0
            ? selectedSetMerchandising.items.map((item, index) => ({
                key: `set-${item.id}-${index}`,
                ...(item.product
                  ? { product: item.product }
                  : { id: item.id, name: item.name }),
              }))
            : [{ key: `set-${selectedSet.slug}`, product: selectedSet }]
          : [];
    if (yearOberegEntry[0]) {
      tiles.push({
        key: "year-obereg-2027",
        product: yearOberegEntry[0].product,
      });
    }
    if (selectedBox) {
      for (let index = 0; index < boxesNeeded; index += 1) {
        tiles.push({ key: `box-${index}`, product: selectedBox });
      }
    }
    return tiles;
  }, [
    mode,
    selectedOrnamentEntries,
    selectedSet,
    selectedSetMerchandising,
    selectedBox,
    boxesNeeded,
    yearOberegEntry,
  ]);

  const total = entriesToAdd.reduce(
    (sum, { product, quantity }) => sum + product.price * quantity,
    0,
  );
  const totalAfterAutomaticDiscounts = total - yearOberegDiscountKopecks / 100;
  const hasSelection = mainEntries.length > 0;

  const figurinesInCart = items.reduce(
    (sum, item) =>
      item.fulfillmentType === "made_to_order" &&
      item.instantMadeToOrder === true
        ? sum +
          item.quantity *
            (item.newYearFigurines ?? newYearFigurinesPerItem(item.productSlug))
        : sum,
    0,
  );
  const customQuantityAfterAdd = figurinesInCart + selectedCustomFigurinesCount;
  const customMinimumMet =
    mode !== "custom" ||
    customQuantityAfterAdd >= MIN_NEW_YEAR_ORNAMENT_QUANTITY;
  const customMissing = Math.max(
    0,
    MIN_NEW_YEAR_ORNAMENT_QUANTITY - customQuantityAfterAdd,
  );
  const limitFor = (product: NewYearConfiguratorProduct) =>
    isYearObereg2027Slug(product.slug)
      ? MAX_YEAR_OBEREG_2027_QUANTITY
      : MAX_MADE_TO_ORDER_QUANTITY;
  const blockedByCart = entriesToAdd.some(
    ({ product, quantity }) =>
      purchasable(product) &&
      quantityInCart(product.slug) + quantity > limitFor(product),
  );
  const canAdd =
    hasSelection &&
    customMinimumMet &&
    entriesToAdd.every(({ product }) => purchasable(product)) &&
    !blockedByCart;
  const yearOberegInCart = yearObereg ? quantityInCart(yearObereg.slug) : 0;
  const yearOberegCanAdd =
    yearObereg &&
    purchasable(yearObereg) &&
    mainEntries.length > 0 &&
    yearOberegInCart < MAX_YEAR_OBEREG_2027_QUANTITY;

  const addSelection = (trigger: HTMLButtonElement) => {
    if (!canAdd) return;
    for (const { product, quantity } of entriesToAdd) {
      add(newYearCartLine(product), quantity);
    }

    const box = selectedBox ? " в подарочном футляре" : "";
    const summaryName =
      mode === "custom"
        ? `Свой набор: ${selectedCustomFigurinesCount} ${pluralFigurines(selectedCustomFigurinesCount)}${box}`
        : `${selectedSet ? newYearDisplayName(selectedSet) : "Новогодний набор"}${box}`;
    const firstProduct = mainEntries[0]?.product;
    flyToCart({
      trigger,
      item: {
        lineKey: `new-year-configurator:${Date.now()}`,
        name: summaryName,
        image: firstProduct ? newYearProductImage(firstProduct) : "",
        price: Math.round(total * 100),
      },
    });
    trackProductEvent(
      "add",
      entriesToAdd.map(({ product, quantity }) => ({
        id: product.slug,
        name: product.name,
        price: product.price,
        quantity,
        category: product.category,
      })),
    );
    reachGoal("add_to_cart", {
      product_id: mode === "custom" ? "new-year-custom-box" : selectedSet?.slug,
      box: selectedBox?.slug ?? "without_printed_box",
    });
    setAdded(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAdded(false), ADDED_MS);
  };

  const applyTemplate = (setSlug: string) => {
    const definition = ornamentSets.find((set) => set.slug === setSlug);
    if (!definition) return;
    const next: Record<string, number> = {};
    for (const id of definition.ids) {
      const slug = ornamentSlug(id);
      const product = smallOrnaments.find((item) => item.slug === slug);
      if (!product || !purchasable(product)) continue;
      const available = Math.max(
        0,
        MAX_MADE_TO_ORDER_QUANTITY - quantityInCart(slug),
      );
      if (available > 0) next[slug] = 1;
    }
    setSelectedQuantities(next);
  };

  const templateSets = useMemo(
    () =>
      ornamentSets.filter((definition) =>
        definition.ids.some((id) => {
          const slug = ornamentSlug(id);
          const product = smallOrnaments.find((item) => item.slug === slug);
          return product && purchasable(product);
        }),
      ),
    [smallOrnaments],
  );

  if (ornaments.length === 0 && sets.length === 0) {
    return (
      <section id="configurator" className="ny-section scroll-mt-24">
        <EmptyState unavailable={catalogUnavailable} />
      </section>
    );
  }

  const customProgress = Math.min(
    MIN_NEW_YEAR_ORNAMENT_QUANTITY,
    Math.max(0, customQuantityAfterAdd),
  );
  const showStickyBar = sectionInView && !summaryInView;
  const barTitle =
    mode === "custom"
      ? selectedCustomFigurinesCount > 0
        ? `Свой набор · ${selectedCustomFigurinesCount} ${pluralFigurines(selectedCustomFigurinesCount)}`
        : "Свой набор · выберите фигурки"
      : selectedSet
        ? newYearDisplayName(selectedSet)
        : "Выберите набор";
  const barHint =
    mode === "custom" && !customMinimumMet
      ? `ещё ${customMissing} ${accusativeFigurines(customMissing)} до минимума`
      : formatPrice(totalAfterAutomaticDiscounts);

  return (
    <section
      id="configurator"
      ref={sectionRef}
      className="ny-section scroll-mt-24"
      aria-labelledby="configurator-title"
      data-cart-fly-scope
    >
      <div role="status" className="sr-only">
        <span key={selectionAnnouncement.version}>
          {selectionAnnouncement.text}
        </span>
      </div>
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="ny-eyebrow">Готовые наборы и свой состав</p>
          <h2 id="configurator-title" className="ny-heading">
            Выберите набор
          </h2>
        </div>
        <p className="max-w-md leading-relaxed text-taupe">
          Три шага: выберите готовый состав из 7, 10 или 14 фигурок
          {maxSetSavings ? ` (выгода до ${maxSetSavings})` : ""} или соберите
          свой поштучно, добавьте подарочный футляр — и в корзину.
        </p>
      </div>

      <StepLabel n={1}>Способ сбора</StepLabel>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <ModeButton
          active={mode === "set"}
          title="Готовый набор"
          text="Четыре продуманных состава на 7, 10 или 14 фигурок — выгоднее поштучной покупки."
          badge="Выгодно"
          featured
          onClick={() => {
            if (mode !== "set") reachGoal("ny_mode_change", { mode: "set" });
            setMode("set");
          }}
        />
        <ModeButton
          active={mode === "custom"}
          title="Свой набор поштучно"
          text={`Любые фигурки ${customOrnamentPrice} — разные или парные. Печатаем партиями, поэтому минимальный заказ — 7 штук.`}
          onClick={() => {
            if (mode !== "custom")
              reachGoal("ny_mode_change", { mode: "custom" });
            setMode("custom");
          }}
        />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div>
          <StepLabel n={2} className="mb-4">
            {mode === "custom"
              ? "Отметьте фигурки — минимум 7 штук"
              : "Выберите готовый набор"}
          </StepLabel>
          {mode === "custom" ? (
            smallOrnaments.length > 0 ? (
              <>
                <div className="mb-4 flex items-start gap-3 rounded-2xl border border-(--ny-accent)/20 bg-(--ny-accent)/5 p-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-(--ny-accent) shadow-sm">
                    <SparklesIcon className="size-4" aria-hidden="true" />
                  </span>
                  <p className="text-sm leading-relaxed text-espresso">
                    {CUSTOM_CHARM_HINT}
                  </p>
                </div>
                <div className="mb-4 rounded-2xl border border-espresso/10 bg-white/60 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-espresso">
                      Выбрано {selectedCustomFigurinesCount}{" "}
                      {pluralFigurines(selectedCustomFigurinesCount)}
                    </span>
                    <span
                      className={cn(
                        "text-xs",
                        customMinimumMet
                          ? "font-medium text-espresso"
                          : "text-(--ny-accent)",
                      )}
                    >
                      {customMinimumMet
                        ? "Минимум набран — можно оформлять"
                        : `Минимум для заказа — ${MIN_NEW_YEAR_ORNAMENT_QUANTITY} шт., осталось ещё ${customMissing}`}
                    </span>
                  </div>
                  <div
                    className="mt-2 h-2 overflow-hidden rounded-full bg-espresso/10"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={MIN_NEW_YEAR_ORNAMENT_QUANTITY}
                    aria-valuenow={customProgress}
                    aria-label="Прогресс набора минимального количества фигурок"
                  >
                    <div
                      className="h-full rounded-full bg-(--ny-accent) transition-all duration-300"
                      style={{
                        width: `${(customProgress / MIN_NEW_YEAR_ORNAMENT_QUANTITY) * 100}%`,
                      }}
                    />
                  </div>
                  {(templateSets.length > 0 ||
                    selectedCustomFigurinesCount > 0) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-taupe">Быстрый старт:</span>
                      {templateSets.map((definition) => (
                        <button
                          key={definition.slug}
                          type="button"
                          onClick={() => applyTemplate(definition.slug)}
                          className="min-h-9 rounded-full border border-espresso/15 bg-white px-3 py-1.5 text-xs text-espresso transition-colors hover:border-espresso/40"
                        >
                          «{definition.name}» за основу
                        </button>
                      ))}
                      {selectedCustomFigurinesCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedQuantities({})}
                          className="min-h-9 rounded-full px-3 py-1.5 text-xs text-taupe underline underline-offset-4 transition-colors hover:text-espresso"
                        >
                          Очистить
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {smallOrnaments.map((product) => (
                    <OrnamentCard
                      key={product.slug}
                      product={product}
                      quantity={selectedQuantities[product.slug] ?? 0}
                      maxQuantity={Math.max(
                        1,
                        MAX_MADE_TO_ORDER_QUANTITY -
                          quantityInCart(product.slug),
                      )}
                      disabled={!purchasable(product)}
                      onSetQuantity={(next) =>
                        setOrnamentQuantity(product.slug, next)
                      }
                    />
                  ))}
                </div>
              </>
            ) : (
              <EmptyState unavailable={catalogUnavailable} />
            )
          ) : orderedSets.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {orderedSets.map((product, index) => (
                <SetCard
                  key={product.slug}
                  product={product}
                  ornamentProducts={ornaments}
                  selected={selectedSetSlug === product.slug}
                  disabled={!purchasable(product)}
                  featured={index === 0}
                  onSelect={() => {
                    if (selectedSetSlug !== product.slug) {
                      reachGoal("ny_set_select", { set: product.slug });
                    }
                    setSelectedSetSlug(product.slug);
                  }}
                />
              ))}
            </div>
          ) : (
            <EmptyState unavailable={catalogUnavailable} />
          )}
        </div>

        <aside
          ref={summaryRef}
          className="rounded-3xl border border-espresso/10 bg-(--ny-paper) p-5 shadow-[0_24px_70px_-46px_rgba(22,21,19,0.55)] lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"
        >
          <div className="flex items-baseline justify-between gap-2">
            <StepLabel n={3}>Ваш выбор</StepLabel>
            {mode === "custom" && (
              <span className="text-xs font-medium text-taupe tabular-nums">
                {selectedCustomFigurinesCount}{" "}
                {pluralFigurines(selectedCustomFigurinesCount)}
              </span>
            )}
          </div>
          <h3 className="mt-3 font-serif text-3xl text-espresso">
            {mode === "custom"
              ? "Свой набор"
              : selectedSet
                ? newYearDisplayName(selectedSet)
                : "Готовый набор"}
          </h3>
          {mode === "set" && selectedSetMerchandising?.definition?.meaning && (
            <p className="mt-1.5 text-xs leading-snug text-taupe">
              {selectedSetMerchandising.definition.meaning}
            </p>
          )}
          <div className="mt-5">
            {/* Всегда не больше двух рядов миниатюр: состав «Сказочного терема»
                из 14 фигурок иначе отталкивает кнопку за нижний край экрана. */}
            <Preview tiles={previewTiles} limit={8} />
          </div>

          <div className="mt-5 space-y-2 text-sm">
            {mainEntries.length === 0 ? (
              <p className="text-taupe">
                {mode === "custom"
                  ? "Отметьте минимум 7 фигурок — можно выбирать как разные, так и по 2–3 одинаковые."
                  : "Выберите готовый набор."}
              </p>
            ) : (
              <>
                <ul className="space-y-2">
                  {entriesToAdd.map(({ product, quantity }) => (
                    <li
                      key={product.slug}
                      className="flex justify-between gap-3"
                    >
                      <span className="min-w-0 text-espresso">
                        {newYearDisplayName(product)}
                        {quantity > 1 && (
                          <span className="text-taupe tabular-nums">
                            {" "}
                            × {quantity}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-taupe tabular-nums">
                        {formatPrice(
                          product.price * quantity,
                          product.currency,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {mode === "set" &&
                  selectedSetMerchandising?.savings !== undefined &&
                  selectedSet && (
                    <p className="text-xs leading-relaxed text-(--ny-accent)">
                      Выгода{" "}
                      {formatPrice(
                        selectedSetMerchandising.savings,
                        selectedSet.currency,
                      )}{" "}
                      по сравнению с покупкой фигурок по отдельности
                    </p>
                  )}
              </>
            )}
          </div>

          {yearObereg && purchasable(yearObereg) && mainEntries.length > 0 && (
            <div className="mt-6 rounded-2xl border border-(--ny-accent)/20 bg-white/75 p-3.5">
              <div className="flex gap-3">
                <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-white">
                  <Image
                    src={newYearProductImage(yearObereg)}
                    alt=""
                    fill
                    sizes="96px"
                    className="object-contain p-1.5"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-espresso">
                    Большой оберег «2027»
                  </p>
                  <p className="mt-1 text-xs leading-snug text-taupe">
                    Главная подвеска года — отдельно от футляра, с карточкой.
                    {selectedFigurinesCount >= 14
                      ? " В большом наборе первая — в подарок."
                      : " К любому новогоднему набору — скидка 25%, а 6 декабря, в день Козы, — 50%."}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-espresso tabular-nums">
                      {formatPrice(yearObereg.price, yearObereg.currency)}
                      {yearOberegSelected &&
                        yearOberegCardDiscountKopecks > 0 && (
                          <span className="ml-2 text-xs text-(--ny-accent)">
                            −{formatPrice(yearOberegCardDiscountKopecks / 100)}
                          </span>
                        )}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant={yearOberegSelected ? "secondary" : "outline"}
                      disabled={!yearOberegCanAdd && !yearOberegSelected}
                      onClick={() =>
                        setYearOberegSelected((current) => !current)
                      }
                      className="rounded-full"
                    >
                      {yearOberegSelected
                        ? "Убрать"
                        : yearOberegCanAdd
                          ? "Добавить"
                          : "Уже в корзине"}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {fittingBox ? (
            <fieldset className="mt-6">
              <legend className="mb-3 text-sm font-medium text-espresso">
                Упаковка
              </legend>
              <div className="space-y-2">
                <BoxOption
                  selected={!giftBox}
                  title="Для себя — защитная упаковка"
                  text="Надёжная транспортная коробка, бережно для доставки"
                  price={0}
                  onSelect={() => setGiftBox(false)}
                />
                <BoxOption
                  selected={giftBox}
                  title={newYearGiftBoxMerchandising(fittingBox.slug).title}
                  text={`${newYearGiftBoxMerchandising(fittingBox.slug).text} — подобран под ваш состав`}
                  price={fittingBox.price}
                  product={fittingBox}
                  onSelect={() =>
                    setGiftBox((current) => {
                      reachGoal("ny_box_toggle", {
                        enabled: !current,
                        box: fittingBox.slug,
                      });
                      return !current;
                    })
                  }
                />
              </div>
              {selectedBox && boxesNeeded > 1 && (
                <p className="mt-3 text-xs leading-relaxed text-taupe">
                  В один футляр помещается {selectedBoxCapacity}{" "}
                  {pluralFigurines(selectedBoxCapacity)} — для вашего состава
                  положим {boxesNeeded} {pluralGiftBoxes(boxesNeeded)},
                  количество можно изменить в корзине.
                </p>
              )}
              {selectedBox && freeCells > 0 && (
                <p className="mt-3 text-xs leading-relaxed text-taupe">
                  В футляре останется {freeCells} свободных{" "}
                  {pluralCells(freeCells)} — можно добрать ещё фигурки сейчас
                  или оставить место для своих игрушек.
                </p>
              )}
              {/* Акция считается только по готовым наборам — см. new-year-second-box-offer */}
              {mode === "set" && (
                <p className="mt-3 rounded-xl bg-(--ny-accent)/8 px-3 py-2.5 text-xs leading-relaxed text-espresso">
                  Дарите двоим? При заказе двух готовых наборов с футлярами
                  футляр для второго — за полцены: скидка посчитается в корзине
                  автоматически.
                </p>
              )}
            </fieldset>
          ) : (
            <p className="mt-6 rounded-xl border border-dashed border-espresso/15 p-3 text-xs leading-relaxed text-taupe">
              Украшения приедут в надёжной защитной упаковке для доставки.
            </p>
          )}

          <div className="mt-6 border-t border-espresso/10 pt-5">
            {yearOberegDiscountKopecks > 0 && (
              <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                <span className="text-taupe">Скидка на оберег 2027</span>
                <span className="text-(--ny-accent) tabular-nums">
                  −{formatPrice(yearOberegDiscountKopecks / 100)}
                </span>
              </div>
            )}
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-taupe">Итого</span>
              <span className="font-serif text-3xl text-espresso tabular-nums">
                {formatPrice(totalAfterAutomaticDiscounts)}
              </span>
            </div>
            {mode === "custom" && !customMinimumMet && (
              <p className="mt-3 text-sm leading-relaxed text-(--ny-accent)">
                Добавьте ещё {customMissing}{" "}
                {accusativeFigurines(customMissing)} — минимальный заказ
                отдельных фигурок: {MIN_NEW_YEAR_ORNAMENT_QUANTITY} шт.
              </p>
            )}
            {blockedByCart && hasSelection && (
              <p className="mt-3 text-sm leading-relaxed text-(--ny-accent)">
                Некоторые изделия уже лежат в корзине в максимальном доступном
                количестве.
              </p>
            )}
            <Button
              type="button"
              size="lg"
              disabled={!canAdd}
              onClick={(event) => addSelection(event.currentTarget)}
              className="mt-4 min-h-12 w-full rounded-full bg-(--ny-deep) text-parchment hover:bg-(--ny-accent)"
            >
              {added ? (
                <>
                  <CheckIcon className="size-4" aria-hidden="true" />
                  Добавлено
                </>
              ) : (
                <>
                  <ShoppingBagIcon className="size-4" aria-hidden="true" />
                  Добавить в корзину
                </>
              )}
            </Button>
            <p className="mt-3 text-xs leading-relaxed text-taupe">
              Создадим ваш набор в мастерской после оплаты за 2–4 дня. Доставка
              в удобный пункт выдачи Ozon обычно стоит около 150 ₽ — точная
              сумма рассчитается на следующем шаге.
            </p>
          </div>
        </aside>
      </div>

      {showStickyBar && (
        // bottom поднимается над плашкой cookie: она выставляет
        // --cookie-banner-height, пока видна (см. cookie-banner.tsx).
        <div className="fixed inset-x-0 [bottom:var(--cookie-banner-height,0px)] z-40 border-t border-espresso/10 bg-parchment/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-espresso">
                {barTitle}
              </p>
              <p className="text-xs text-taupe tabular-nums">{barHint}</p>
            </div>
            {fittingBox && (
              <button
                type="button"
                aria-pressed={giftBox}
                onClick={() => setGiftBox((current) => !current)}
                className={cn(
                  "min-h-10 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors",
                  giftBox
                    ? "border-(--ny-accent) bg-(--ny-accent) text-white"
                    : "border-espresso/20 text-espresso",
                )}
              >
                Футляр +{formatPrice(fittingBox.price, fittingBox.currency)}
              </button>
            )}
            <Button
              type="button"
              disabled={!canAdd}
              onClick={(event) => addSelection(event.currentTarget)}
              className="min-h-10 shrink-0 rounded-full bg-(--ny-deep) px-4 text-sm text-parchment hover:bg-(--ny-accent)"
            >
              {added ? (
                <>
                  <CheckIcon className="size-4" aria-hidden="true" />
                  <span className="sr-only">Добавлено в корзину</span>
                </>
              ) : (
                "В корзину"
              )}
            </Button>
          </div>
        </div>
      )}

      {charmMilestone !== null && mode === "custom" && (
        <div
          key={charmMilestone}
          role="status"
          className="fixed bottom-24 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-start gap-3 rounded-2xl border border-(--ny-accent)/25 bg-white/95 p-4 pr-11 text-espresso shadow-[0_18px_44px_-20px_rgba(165,33,39,0.45)] backdrop-blur animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none sm:left-auto sm:right-6 sm:translate-x-0"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-(--ny-accent)/10 text-(--ny-accent)">
            <SparklesIcon className="size-4" aria-hidden="true" />
          </span>
          <p className="min-w-0 flex-1 text-sm leading-snug">
            <span className="block font-medium">
              {CHARM_TOASTS[charmMilestone]?.title}
            </span>
            <span className="mt-0.5 block text-taupe">
              {CHARM_TOASTS[charmMilestone]?.text}
            </span>
          </p>
          <button
            type="button"
            aria-label="Закрыть подсказку"
            onClick={() => {
              window.clearTimeout(charmTimer.current);
              setCharmMilestone(null);
            }}
            className="absolute right-1 top-1 grid size-11 place-items-center rounded-full text-taupe transition-colors hover:bg-espresso/5 hover:text-espresso"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {nudge && !sectionInView && (
        <button
          type="button"
          onClick={() => {
            setNudge(null);
            document
              .getElementById("configurator")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          className="fixed [bottom:calc(var(--cookie-banner-height,0px)+1rem)] left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-espresso/15 bg-(--ny-deep) px-4 py-3 text-left text-parchment shadow-[0_18px_44px_-18px_rgba(127,45,38,0.55)] sm:left-auto sm:right-6 sm:w-auto sm:translate-x-0"
        >
          <CheckIcon
            className="size-5 shrink-0 text-parchment"
            strokeWidth={2.5}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 text-sm leading-snug">
            <span className="block font-medium">
              «{nudge}» — в вашем наборе
            </span>
            <span className="block text-xs text-parchment/70">
              Всего {selectedCustomFigurinesCount}{" "}
              {pluralFigurines(selectedCustomFigurinesCount)}
              {customMinimumMet
                ? " — минимум набран"
                : `, нужно ещё ${customMissing}`}
              . Перейти к набору →
            </span>
          </span>
        </button>
      )}
    </section>
  );
}
