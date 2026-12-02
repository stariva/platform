"use client";

import {
  ArrowRightIcon,
  CalendarClockIcon,
  GiftIcon,
  LockKeyholeIcon,
  PackageCheckIcon,
  RulerIcon,
  TruckIcon,
} from "lucide-react";
import Link from "next/link";
import type { Ref } from "react";
import { ContactMasterButton } from "@/components/stariva/contact-master";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { FulfillmentType } from "@/lib/cart/cart-context";

import { IN_STOCK_SHIP_DAYS, pluralItems } from "@/lib/in-stock";
import { MADE_TO_ORDER_DAYS } from "@/lib/made-to-order";
import { YEAR_OBEREG_2027_HREF } from "@/lib/new-year";
import { formatPrice } from "@/lib/products";
import { cn } from "@/lib/utils";

/** Обычные разделы корзины плюс новогодние изделия с мгновенной оплатой. */
export type CartCheckoutKind = FulfillmentType | "instant_made_to_order";

const COPY: Record<
  CartCheckoutKind,
  {
    delivery: string;
    deliveryValue: string;
    totalLabel: string;
    checkoutLabel: string;
    checkoutHref: string;
    unavailable: (count: number) => string;
    perks: (leadTime: string) => { Icon: typeof TruckIcon; text: string }[];
  }
> = {
  stock: {
    delivery: "Доставка Ozon",
    deliveryValue: "на следующем шаге",
    totalLabel: "Итого",
    checkoutLabel: "Перейти к оформлению",
    checkoutHref: "/checkout",
    unavailable: (count) =>
      count === 1
        ? "Одного изделия уже нет в наличии."
        : `${count} ${pluralItems(count)} уже нет в наличии.`,
    perks: () => [
      { Icon: PackageCheckIcon, text: `Отправим за ${IN_STOCK_SHIP_DAYS}` },
      { Icon: TruckIcon, text: "Доставка в пункт выдачи Ozon по всей России" },
      { Icon: LockKeyholeIcon, text: "Безопасная онлайн-оплата через ЮKassa" },
    ],
  },
  instant_made_to_order: {
    delivery: "Доставка Ozon",
    deliveryValue: "на следующем шаге",
    totalLabel: "Итого",
    checkoutLabel: "Перейти к оплате",
    checkoutHref: "/checkout/made-to-order/instant",
    unavailable: (count) =>
      count === 1
        ? "Одно изделие сейчас нельзя заказать."
        : `${count} ${pluralItems(count)} сейчас нельзя заказать.`,
    perks: (leadTime) => [
      {
        Icon: PackageCheckIcon,
        text: `Напечатаем после оплаты, обычно за ${leadTime}`,
      },
      { Icon: TruckIcon, text: "Доставка в пункт выдачи Ozon по всей России" },
      { Icon: LockKeyholeIcon, text: "Безопасная онлайн-оплата через ЮKassa" },
    ],
  },
  made_to_order: {
    delivery: "Доставка",
    deliveryValue: "согласует мастер",
    totalLabel: "По каталогу",
    checkoutLabel: "Оформить заявку",
    checkoutHref: "/checkout/made-to-order",
    unavailable: (count) =>
      count === 1
        ? "Одно изделие снято с продажи."
        : `${count} ${pluralItems(count)} сняты с продажи.`,
    perks: (leadTime) => [
      {
        Icon: RulerIcon,
        text: "Сейчас без оплаты: мастер свяжется и согласует мерки, цену и доставку",
      },
      {
        Icon: LockKeyholeIcon,
        text: "Предоплата 50% — после согласования, остаток — когда изделие готово",
      },
      {
        Icon: PackageCheckIcon,
        text: `Сплетём вручную, обычно за ${leadTime}`,
      },
    ],
  },
};

interface CartSummaryProps {
  /** Готовые изделия отправляет Ozon, изделия под заказ плетёт и отправляет мастер */
  kind: CartCheckoutKind;
  /** Сумма и количество только по тем изделиям, которые можно купить */
  subtotal: number;
  /** Автоматическая скидка на товары, в копейках. */
  discount?: number;
  /** Расшифровка автоматических скидок, в копейках. */
  discountRows?: { label: string; amount: number }[];
  /** Показать новогоднее предложение про второй подарок. */
  secondSetOffer?: boolean;
  count: number;
  unavailableCount: number;
  checking: boolean;
  onRemoveUnavailable: () => void;
  /** Срок изготовления изделий под заказ: из изделий в корзине, иначе общий */
  leadTime?: string;
  /** Кнопка оформления — по ней мобильная панель понимает, что итог на экране */
  ctaRef?: Ref<HTMLDivElement>;
  /** «18 ноября»: в заказе есть товар, который отправим не сразу */
  shipsFrom?: string | null;
  /** Почему оформление заблокировано даже при доступных изделиях. */
  minimumOrderMessage?: string;
}

export function CartSummary({
  kind,
  subtotal,
  discount = 0,
  discountRows,
  secondSetOffer = false,
  count,
  unavailableCount,
  checking,
  onRemoveUnavailable,
  leadTime = MADE_TO_ORDER_DAYS,
  ctaRef,
  shipsFrom,
  minimumOrderMessage,
}: CartSummaryProps) {
  const blocked =
    unavailableCount > 0 || count === 0 || Boolean(minimumOrderMessage);
  const copy = COPY[kind];
  // Дату отправки показываем отдельной плашкой над кнопкой, в списке она лишняя
  const allPerks = copy.perks(leadTime);
  const perks = shipsFrom
    ? allPerks.filter((perk) => perk.Icon !== PackageCheckIcon)
    : allPerks;

  return (
    <aside className="lg:sticky lg:top-28 space-y-4">
      <div className="bg-sand rounded-2xl p-5 sm:p-6">
        <h2 className="font-serif text-2xl text-espresso mb-5">Сумма заказа</h2>

        <dl className="space-y-3 text-sm">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-taupe">
              {count} {pluralItems(count)}
            </dt>
            <dd className="text-espresso tabular-nums">
              {formatPrice(subtotal / 100)}
            </dd>
          </div>
          {discount > 0 &&
            (discountRows && discountRows.length > 0 ? (
              discountRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-baseline justify-between gap-4"
                >
                  <dt className="text-taupe">{row.label}</dt>
                  <dd className="text-terracotta-dark tabular-nums">
                    −{formatPrice(row.amount / 100)}
                  </dd>
                </div>
              ))
            ) : (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-taupe">Автоматическая скидка</dt>
                <dd className="text-terracotta-dark tabular-nums">
                  −{formatPrice(discount / 100)}
                </dd>
              </div>
            ))}
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-taupe">{copy.delivery}</dt>
            <dd className="text-taupe text-right">{copy.deliveryValue}</dd>
          </div>
        </dl>

        <div className="mt-5 pt-5 border-t border-espresso/10 flex items-baseline justify-between gap-4">
          <span className="text-espresso">{copy.totalLabel}</span>
          <span className="text-espresso text-2xl font-medium tabular-nums">
            {formatPrice((subtotal - discount) / 100)}
          </span>
        </div>

        {shipsFrom && (
          <div
            role="note"
            className="mt-5 flex items-center gap-3 rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-3"
          >
            <CalendarClockIcon
              className="size-6 shrink-0 text-terracotta"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <p className="text-sm font-semibold leading-snug text-espresso">
              Заказ отправим с {shipsFrom}
            </p>
          </div>
        )}

        {unavailableCount > 0 && (
          <div className="mt-5 rounded-xl bg-parchment px-4 py-3 text-sm text-espresso">
            <p>{copy.unavailable(unavailableCount)}</p>
            <button
              type="button"
              onClick={onRemoveUnavailable}
              className="mt-1 underline underline-offset-4 hover:text-taupe transition-colors"
            >
              Убрать и продолжить
            </button>
          </div>
        )}

        {minimumOrderMessage && (
          <div className="mt-5 rounded-xl border border-terracotta/30 bg-parchment px-4 py-3 text-sm leading-relaxed text-espresso">
            {minimumOrderMessage}{" "}
            <Link
              href="/novogodnie-ukrasheniya#configurator"
              className="underline underline-offset-4 hover:text-taupe transition-colors"
            >
              Выбрать фигурки
            </Link>
          </div>
        )}

        {secondSetOffer && (
          <div className="mt-5 flex gap-3 rounded-xl border border-terracotta/30 bg-parchment px-4 py-3">
            <GiftIcon
              className="size-5 shrink-0 text-terracotta"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <div className="min-w-0 text-sm leading-relaxed">
              <p className="font-medium text-espresso">Берёте в подарок?</p>
              <p className="mt-1 text-taupe">
                При заказе 2-х любых наборов — подарочная коробка на второй
                набор со скидкой 50%. Большой оберег «2027» к набору — на 25%
                дешевле, а 6 декабря — вдвое.
              </p>
              <Link
                href={YEAR_OBEREG_2027_HREF}
                className="mt-1 inline-block text-xs font-medium text-espresso underline underline-offset-4 hover:text-taupe transition-colors"
              >
                Добавить оберег года
              </Link>
              <p className="mt-1 text-xs text-taupe">
                {discount > 0
                  ? "Скидка уже применена автоматически."
                  : "Скидка применится автоматически в корзине и при оплате."}
              </p>
              <Link
                href="/novogodnie-ukrasheniya#configurator"
                className="mt-1 inline-block text-xs font-medium text-espresso underline underline-offset-4 hover:text-taupe transition-colors"
              >
                Собрать ещё набор
              </Link>
            </div>
          </div>
        )}

        <div ref={ctaRef} className="mt-5">
          <CheckoutButton
            kind={kind}
            blocked={blocked}
            className="w-full h-14"
          />
        </div>

        <div
          className="mt-3 h-4 flex items-center justify-center gap-1.5 text-xs text-taupe"
          aria-live="polite"
        >
          {checking && (
            <>
              <Spinner className="size-3" />
              Проверяем наличие и цены…
            </>
          )}
        </div>
      </div>

      <ul className="px-1 space-y-3 text-[13px] text-taupe">
        {perks.map(({ Icon, text }) => (
          <li key={text} className="flex gap-3">
            <Icon
              className="size-4 shrink-0 mt-px text-espresso"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            {text}
          </li>
        ))}
      </ul>

      <p className="px-1 text-[13px] text-taupe">
        Есть вопрос по заказу?{" "}
        <ContactMasterButton
          source="cart"
          message="Здравствуйте, Ольга! У меня вопрос по заказу."
          className="text-espresso underline underline-offset-4 hover:text-taupe transition-colors"
        >
          Напишите мастеру
        </ContactMasterButton>
      </p>
    </aside>
  );
}

function CheckoutButton({
  kind,
  blocked,
  className,
}: {
  kind: CartCheckoutKind;
  blocked: boolean;
  className?: string;
}) {
  const { checkoutHref, checkoutLabel } = COPY[kind];
  const classes = cn(
    "rounded-full bg-espresso text-parchment hover:bg-espresso/85 text-[15px]",
    className,
  );
  if (blocked) {
    return (
      <Button type="button" disabled className={classes}>
        {checkoutLabel}
      </Button>
    );
  }
  return (
    <Button asChild className={classes}>
      <Link href={checkoutHref}>
        {checkoutLabel}
        <ArrowRightIcon aria-hidden="true" />
      </Link>
    </Button>
  );
}

/**
 * На телефоне итог оказывается под списком изделий — держим сумму и кнопку
 * под пальцем, пока основная кнопка не появится на экране.
 */
export function MobileCheckoutBar({
  kind,
  subtotal,
  discount = 0,
  secondSetOffer = false,
  count,
  blocked,
  blockedNote,
  visible,
}: {
  kind: CartCheckoutKind;
  subtotal: number;
  discount?: number;
  secondSetOffer?: boolean;
  count: number;
  blocked: boolean;
  blockedNote?: string;
  visible: boolean;
}) {
  return (
    <div
      aria-hidden={!visible}
      inert={!visible}
      className={cn(
        "lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-espresso/10 bg-parchment/95 backdrop-blur-md px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] transition-transform duration-300",
        visible ? "translate-y-0" : "translate-y-full",
      )}
    >
      <div className="max-w-xl mx-auto">
        {blockedNote ? (
          <p className="mb-1.5 text-center text-xs leading-tight text-taupe">
            {blockedNote}
          </p>
        ) : (
          secondSetOffer && (
            <p className="mb-1.5 text-center text-xs leading-tight text-taupe">
              2 набора — коробка на второй −50%
            </p>
          )
        )}
        <div className="flex items-center gap-4">
          <div className="min-w-0">
            <p className="text-lg font-medium text-espresso tabular-nums leading-tight">
              {formatPrice((subtotal - discount) / 100)}
            </p>
            <p className="text-xs text-taupe whitespace-nowrap leading-tight">
              {count} {pluralItems(count)}
            </p>
          </div>
          <CheckoutButton
            kind={kind}
            blocked={blocked}
            className="flex-1 h-12"
          />
        </div>
      </div>
    </div>
  );
}
