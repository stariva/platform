"use client";

import {
  CheckIcon,
  CopyIcon,
  LockKeyholeIcon,
  SparklesIcon,
} from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdventPhase } from "@/lib/advent";
import { reachGoal } from "@/lib/analytics";
import { cn } from "@/lib/utils";

/**
 * Закрытое окошко: в ответ страницы уходят только номер и дата, чтобы история
 * и промокод не раскрывались раньше срока через HTML.
 */
export interface AdventLockedDay {
  day: number;
  label: string;
  locked: true;
}

export interface AdventCalendarDay {
  day: number;
  label: string;
  locked: false;
  ornamentId: string;
  name: string;
  image: string;
  meaning: string;
  detail: string;
  tale: string;
  promoCode: string;
  discountPercent: number;
  href: string;
}

interface AdventCalendarProps {
  days: (AdventCalendarDay | AdventLockedDay)[];
  currentDay: number | null;
  phase: AdventPhase;
}

function CopyPromoButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Буфер недоступен (например, http) — код всё равно виден и выделяется.
    }
    setCopied(true);
    reachGoal("advent_copy_promo");
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="group flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-terracotta/50 bg-cream px-4 py-3 text-left transition-colors hover:border-terracotta focus-visible:outline-2 focus-visible:outline-terracotta"
      aria-label={`Скопировать промокод ${code}`}
    >
      <span className="font-mono text-lg tracking-[0.2em] text-espresso select-all">
        {code}
      </span>
      <span className="flex items-center gap-1.5 text-xs text-taupe transition-colors group-hover:text-terracotta">
        {copied ? (
          <>
            <CheckIcon className="size-4 text-success" aria-hidden />
            Скопировано
          </>
        ) : (
          <>
            <CopyIcon className="size-4" aria-hidden />
            Копировать
          </>
        )}
      </span>
    </button>
  );
}

function DayDialog({
  entry,
  open,
  onOpenChange,
  onCloseAutoFocus,
  isToday,
  promoExpired,
}: {
  entry: AdventCalendarDay | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  isToday: boolean;
  promoExpired: boolean;
}) {
  if (!entry) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto overscroll-contain border-birch bg-parchment p-0"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-sand">
          <Image
            src={entry.image}
            alt={entry.name}
            fill
            sizes="(max-width: 640px) 100vw, 512px"
            className="object-contain p-6"
          />
          <span className="absolute left-4 top-4 rounded-full bg-espresso/85 px-3 py-1 text-xs tracking-wide text-cream">
            Окошко {entry.day} · {entry.label}
          </span>
        </div>
        <div className="flex flex-col gap-4 p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="font-serif text-2xl text-espresso">
              {entry.name}
            </DialogTitle>
            <DialogDescription className="sr-only">
              История фигурки «{entry.name}» и промокод дня
            </DialogDescription>
          </DialogHeader>
          <p className="font-serif italic leading-relaxed text-terracotta-dark">
            {entry.tale}
          </p>
          <div className="space-y-1.5 text-sm leading-relaxed text-taupe">
            <p>
              <span className="font-medium text-espresso">{entry.meaning}</span>{" "}
              {entry.detail}
            </p>
          </div>

          {entry.day === 6 && isToday && (
            <p className="rounded-2xl border border-terracotta/25 bg-terracotta/8 px-4 py-3 text-sm leading-relaxed text-espresso">
              День Козы: большой оберег «2027» к новогоднему набору сегодня
              стоит вдвое дешевле. Скидка применится в корзине автоматически и
              сложится с промокодом дня.
            </p>
          )}

          <div className="mt-1 flex flex-col gap-3 rounded-2xl border border-birch bg-white/70 p-4">
            <p className="text-xs uppercase tracking-[0.15em] text-taupe">
              Бонус дня — скидка {entry.discountPercent}%
            </p>
            <CopyPromoButton code={entry.promoCode} />
            {isToday ? (
              <p className="text-xs text-terracotta-dark">
                Действует только сегодня — до полуночи по Москве. Введите код в
                заказе на быстрой оплате.
              </p>
            ) : promoExpired ? (
              <p className="text-xs text-taupe">
                Этот промокод действовал {entry.label}. Загляните в сегодняшнее
                окошко — там свежий бонус дня.
              </p>
            ) : (
              <p className="text-xs text-taupe">
                Промокод действует {entry.label} — до полуночи по Москве.
              </p>
            )}
          </div>

          <Button asChild size="lg" className="mt-1">
            <Link href={entry.href}>Собрать набор с этой фигуркой</Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function WindowButton({
  entry,
  state,
  onOpen,
}: {
  entry: AdventCalendarDay | AdventLockedDay;
  state: "locked" | "today" | "open";
  onOpen: (trigger: HTMLButtonElement) => void;
}) {
  const locked = entry.locked;
  return (
    <motion.button
      type="button"
      disabled={locked}
      onClick={(event) => onOpen(event.currentTarget)}
      whileHover={locked ? undefined : { scale: 1.04, rotate: -1 }}
      whileTap={locked ? undefined : { scale: 0.97 }}
      aria-label={
        locked
          ? `Окошко ${entry.day} — откроется ${entry.label}`
          : `Окошко ${entry.day}: ${entry.name}`
      }
      className={cn(
        "group relative flex aspect-[3/4] flex-col items-center justify-center overflow-hidden rounded-2xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta",
        locked &&
          "cursor-default border-espresso/15 bg-espresso/[0.06] text-espresso/50",
        state === "today" &&
          "border-terracotta bg-terracotta/10 shadow-[0_0_28px_-6px] shadow-terracotta/50",
        state === "open" && "border-birch bg-cream",
      )}
    >
      {entry.locked ? (
        <>
          <LockKeyholeIcon
            className="mb-2 size-5 text-espresso/30"
            aria-hidden
          />
          <span className="font-serif text-4xl text-espresso/40">
            {entry.day}
          </span>
          <span className="mt-1 text-[10px] uppercase tracking-[0.12em] text-espresso/35">
            {entry.label}
          </span>
        </>
      ) : (
        <>
          {state === "today" && (
            <motion.span
              className="absolute right-2 top-2 text-terracotta"
              animate={{ rotate: [0, 18, -12, 0], scale: [1, 1.2, 1] }}
              transition={{ duration: 2.4, repeat: Infinity }}
            >
              <SparklesIcon className="size-4" aria-hidden />
            </motion.span>
          )}
          <span className="relative aspect-square w-2/3">
            <Image
              src={entry.image}
              alt=""
              fill
              sizes="(max-width: 640px) 33vw, 15vw"
              className="object-contain"
            />
          </span>
          <span
            className={cn(
              "mt-1 font-serif text-lg",
              state === "today" ? "text-terracotta-dark" : "text-espresso/70",
            )}
          >
            {entry.day}
          </span>
          {state === "today" && (
            <span className="mt-0.5 text-[10px] uppercase tracking-[0.12em] text-terracotta">
              Сегодня
            </span>
          )}
        </>
      )}
    </motion.button>
  );
}

/**
 * Сетка 14 окошек: закрытые — интрига с датой, открытые — фигурка дня,
 * сегодняшнее подсвечено. Клик по открытому — история и промокод дня.
 */
export function AdventCalendar({
  days,
  currentDay,
  phase,
}: AdventCalendarProps) {
  const [selected, setSelected] = useState<AdventCalendarDay | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  // Окошки не являются DialogTrigger, поэтому фокус после закрытия
  // возвращаем к открывшей кнопке вручную.
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  function stateOf(
    entry: AdventCalendarDay | AdventLockedDay,
  ): "locked" | "today" | "open" {
    if (entry.locked) return "locked";
    if (entry.day === currentDay) return "today";
    return "open";
  }

  function open(entry: AdventCalendarDay, trigger: HTMLButtonElement) {
    triggerRef.current = trigger;
    setSelected(entry);
    setDialogOpen(true);
    reachGoal("advent_open_window", { day: entry.day });
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-7">
        {days.map((entry) => (
          <WindowButton
            key={entry.day}
            entry={entry}
            state={stateOf(entry)}
            onOpen={(trigger) => {
              if (!entry.locked) open(entry, trigger);
            }}
          />
        ))}
      </div>
      <DayDialog
        entry={selected}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
        isToday={selected !== null && selected.day === currentDay}
        promoExpired={
          selected !== null &&
          (phase === "finished" ||
            (currentDay !== null && selected.day < currentDay))
        }
      />
    </>
  );
}
