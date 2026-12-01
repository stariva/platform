"use client";

import { CheckIcon, Share2Icon, SparklesIcon } from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { reachGoal } from "@/lib/analytics";
import {
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  NEW_YEAR_PATH,
  type Ornament,
  ornamentImage,
  ornamentSlug,
  ornaments,
  pluralFigurines,
  pluralOrnaments,
} from "@/lib/new-year";
import {
  birthDateSchema,
  lifePathEssences,
  lifePathNumber,
  masterNumberNotes,
  OBEREG_YEAR,
  parseOberegNumberParam,
  parseStoredOberegResult,
  personalYearNumber,
  readingForNumber,
  resolveOberegPickIds,
  YEAR_SYMBOL_ID,
} from "@/lib/obereg";
import { formatPrice } from "@/lib/products";
import { cn } from "@/lib/utils";

/** Данные фигурки для игры: статика коллекции плюс живой товар, если он есть. */
export interface OberegOrnamentData {
  slug: string;
  image: string;
  price?: number;
  currency?: string;
  purchasable: boolean;
}

export type OberegOrnamentMap = Partial<
  Record<Ornament["id"], OberegOrnamentData>
>;

type Phase = "input" | "calculating" | "result";

interface BirthDate {
  day: string;
  month: string;
  year: string;
}

const CALCULATING_MS = 1400;
const STORAGE_KEY = "stariva:obereg-2027-result";

function readStoredResult() {
  try {
    const stored = parseStoredOberegResult(
      window.sessionStorage.getItem(STORAGE_KEY),
    );
    return stored && readingForNumber(stored.number) ? stored : null;
  } catch {
    // sessionStorage недоступен — начинаем с пустой формы
    return null;
  }
}
const digitOnly = (value: string) => value.replace(/\D/g, "");

function ornamentMeta(id: Ornament["id"]) {
  return ornaments.find((item) => item.id === id);
}

function imageFor(id: Ornament["id"]): string {
  return ornamentImage(id);
}
function PickCard({
  id,
  data,
  size,
  badge,
  index,
  featured,
}: {
  id: Ornament["id"];
  data: OberegOrnamentMap;
  size: "large" | "small";
  badge?: string;
  index: number;
  featured?: boolean;
}) {
  const meta = ornamentMeta(id);
  const product = data[id];
  if (!meta) return null;
  const large = size === "large";
  return (
    <figure
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-espresso/8 bg-white shadow-[0_10px_30px_-18px_rgba(22,21,19,0.25)] transition-transform duration-300 animate-in fade-in zoom-in-95 fill-mode-backwards motion-reduce:animate-none",
        large ? "p-4" : "p-3",
        // Символ года на телефоне — горизонтальная карточка во всю ширину,
        // на планшете и десктопе выравнивается в общую сетку.
        featured && "flex-row items-center sm:flex-col sm:items-stretch",
      )}
      style={{ animationDelay: `${120 + index * 90}ms` }}
    >
      {badge && (
        <span className="absolute left-3 top-3 z-10 rounded-full bg-(--ny-accent) px-2.5 py-1 text-[11px] font-medium tracking-wide text-white">
          {badge}
        </span>
      )}
      <span
        className={cn(
          "relative block aspect-square overflow-hidden rounded-xl bg-(--ny-paper)",
          featured ? "w-2/5 shrink-0 sm:w-full" : "w-full",
        )}
      >
        <Image
          src={imageFor(id)}
          alt={`${meta.name} — ${meta.detail}`}
          fill
          sizes={
            large
              ? "(max-width: 640px) 45vw, 240px"
              : "(max-width: 640px) 30vw, 160px"
          }
          className={cn(
            "object-contain transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none",
            featured ? "p-4 pt-9 sm:p-3" : "p-3",
          )}
        />
      </span>
      <figcaption
        className={cn("flex flex-1 flex-col", featured ? "mt-0 pl-1" : "mt-3")}
      >
        <span
          className={cn(
            "font-medium text-espresso",
            large ? "text-base" : "text-sm",
            featured && "pt-6 sm:pt-0",
          )}
        >
          {meta.name}
        </span>
        <span className="mt-1 flex-1 text-[13px] leading-snug text-taupe">
          {meta.meaning}
        </span>
        {product?.purchasable &&
          product.price &&
          product.currency === "RUB" && (
            <span className="mt-2 text-[13px] font-medium text-espresso">
              {formatPrice(product.price)}
            </span>
          )}
      </figcaption>
    </figure>
  );
}

export function OberegGame({ data }: { data: OberegOrnamentMap }) {
  const searchParams = useSearchParams();
  const sharedParam = searchParams.get("god");
  const sharedNumber = parseOberegNumberParam(sharedParam);
  const [phase, setPhase] = useState<Phase>("input");
  const [date, setDate] = useState<BirthDate>({ day: "", month: "", year: "" });
  const [error, setError] = useState<string | null>(null);
  const [resultNumber, setResultNumber] = useState<number | null>(null);
  const [lifePath, setLifePath] = useState<ReturnType<
    typeof lifePathNumber
  > | null>(null);
  const [sharedView, setSharedView] = useState(false);
  const [copied, setCopied] = useState(false);
  const dayRef = useRef<HTMLInputElement>(null);
  const monthRef = useRef<HTMLInputElement>(null);
  const yearRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const processedSharedParamRef = useRef<string | null>(null);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  // Без параметра показываем собственный результат текущей вкладки
  // из sessionStorage (дата рождения туда не пишется), иначе — пустую форму.
  const showOwnResult = useCallback(() => {
    const stored = readStoredResult();
    setResultNumber(stored?.number ?? null);
    setLifePath(stored?.lifePath ?? null);
    setSharedView(false);
    setPhase(stored ? "result" : "input");
  }, []);

  useEffect(() => {
    if (
      !parseOberegNumberParam(
        new URLSearchParams(window.location.search).get("god"),
      )
    ) {
      showOwnResult();
    }
  }, [showOwnResult]);

  // Ссылка с результатом (?god=5) — показываем чужую подборку и зовём
  // рассчитать свою. Эффект следит и за переходами по карточкам чисел,
  // а при возврате на адрес без `god` («Назад») убирает чужую подборку.
  useEffect(() => {
    if (!sharedNumber) {
      if (processedSharedParamRef.current !== null) {
        processedSharedParamRef.current = null;
        showOwnResult();
      }
      return;
    }
    if (processedSharedParamRef.current === sharedParam) return;
    processedSharedParamRef.current = sharedParam;
    setResultNumber(sharedNumber);
    setLifePath(null);
    setSharedView(true);
    setPhase("result");
    reachGoal("obereg_shared_result_view", { number: sharedNumber });
  }, [sharedParam, sharedNumber, showOwnResult]);

  const reading = resultNumber ? readingForNumber(resultNumber) : undefined;
  const availableIds = useMemo(
    () =>
      new Set(
        Object.entries(data)
          .filter(([, item]) => item?.purchasable)
          .map(([id]) => id as Ornament["id"]),
      ),
    [data],
  );
  const pickIds = useMemo(
    () =>
      resultNumber ? resolveOberegPickIds(resultNumber, availableIds) : [],
    [resultNumber, availableIds],
  );

  const isCompleteSet = pickIds.length >= MIN_NEW_YEAR_ORNAMENT_QUANTITY;

  const picksTotal = useMemo(() => {
    if (!isCompleteSet) return undefined;
    let total = 0;
    let count = 0;
    for (const id of pickIds) {
      const product = data[id];
      if (product?.purchasable && product.price && product.currency === "RUB") {
        total += product.price;
        count += 1;
      }
    }
    return count === pickIds.length && count > 0 ? total : undefined;
  }, [pickIds, data, isCompleteSet]);

  const configuratorHref = useMemo(() => {
    if (pickIds.length === 0) return `${NEW_YEAR_PATH}#configurator`;
    const slugs = pickIds.map((id) => ornamentSlug(id)).join(",");
    return `${NEW_YEAR_PATH}?ornaments=${slugs}#configurator`;
  }, [pickIds]);

  const update =
    (field: keyof BirthDate, maxLength: number, next?: () => void) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = digitOnly(event.target.value).slice(0, maxLength);
      setDate((current) => ({ ...current, [field]: value }));
      setError(null);
      if (value.length === maxLength && next) next();
    };

  const calculate = () => {
    const parsed = birthDateSchema.safeParse(date);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          "Проверьте день, месяц и год рождения",
      );
      return;
    }
    const { day, month, year } = parsed.data;
    setError(null);
    setPhase("calculating");
    const personal = personalYearNumber(day, month, OBEREG_YEAR);
    const path = lifePathNumber(day, month, year);
    reachGoal("obereg_calc", {
      personal_number: personal,
      life_path: path.base,
      ...(path.master ? { master: path.master } : {}),
    });
    timerRef.current = window.setTimeout(() => {
      setResultNumber(personal);
      setLifePath(path);
      setSharedView(false);
      setPhase("result");
      reachGoal("obereg_result", { number: personal });
      try {
        window.sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ number: personal, lifePath: path }),
        );
      } catch {
        // sessionStorage недоступен — результат останется в состоянии вкладки
      }
      const url = new URL(window.location.href);
      if (url.searchParams.has("god")) {
        processedSharedParamRef.current = null;
        url.searchParams.delete("god");
        window.history.replaceState(null, "", url);
      }
      window.setTimeout(() => {
        resultRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 80);
    }, CALCULATING_MS);
  };

  const share = async () => {
    if (!resultNumber || !reading) return;
    const url = new URL(window.location.href);
    url.searchParams.set("god", String(resultNumber));
    const text = `Мой оберег на ${OBEREG_YEAR} год — число ${resultNumber}, «${reading.title}». А какой оберег у тебя?`;
    reachGoal("obereg_share", { number: resultNumber });
    if (navigator.share) {
      try {
        await navigator.share({ title: text, text, url: url.toString() });
        return;
      } catch {
        // Пользователь отменил шаринг — не считаем ошибкой
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url.toString()}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Буфер обмена недоступен — молча пропускаем
    }
  };

  const reset = () => {
    setPhase("input");
    setResultNumber(null);
    setLifePath(null);
    setSharedView(false);
    setDate({ day: "", month: "", year: "" });
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // sessionStorage недоступен — пропускаем
    }
    processedSharedParamRef.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete("god");
    window.history.replaceState(null, "", url);
    window.setTimeout(() => dayRef.current?.focus(), 60);
  };

  return (
    <div id="game" className="w-full scroll-mt-24">
      {phase !== "result" && (
        <div className="mx-auto w-full max-w-xl rounded-3xl border border-espresso/8 bg-white/90 p-6 shadow-[0_24px_60px_-32px_rgba(127,45,38,0.35)] backdrop-blur sm:p-8">
          {phase === "input" ? (
            <>
              <div className="mb-6 flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-full bg-(--ny-accent)/10 text-(--ny-accent)">
                  <SparklesIcon className="size-4" aria-hidden="true" />
                </span>
                <h2 className="font-serif text-2xl text-espresso">
                  Ваша дата рождения
                </h2>
              </div>
              <div
                data-analytics-private
                className="ym-hide-content flex items-start gap-3"
              >
                <label className="flex-1">
                  <span className="mb-1.5 block text-xs font-medium tracking-wide text-taupe">
                    День
                  </span>
                  <input
                    ref={dayRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="bday-day"
                    placeholder="15"
                    aria-label="День рождения"
                    value={date.day}
                    onChange={update("day", 2, () => monthRef.current?.focus())}
                    className="ym-disable-keys h-14 w-full rounded-2xl border border-espresso/15 bg-parchment text-center font-serif text-2xl text-espresso outline-none transition-colors placeholder:text-espresso/25 focus:border-(--ny-accent) focus:ring-2 focus:ring-(--ny-accent)/20"
                  />
                </label>
                <label className="flex-1">
                  <span className="mb-1.5 block text-xs font-medium tracking-wide text-taupe">
                    Месяц
                  </span>
                  <input
                    ref={monthRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="bday-month"
                    placeholder="03"
                    aria-label="Месяц рождения"
                    value={date.month}
                    onChange={update("month", 2, () =>
                      yearRef.current?.focus(),
                    )}
                    className="ym-disable-keys h-14 w-full rounded-2xl border border-espresso/15 bg-parchment text-center font-serif text-2xl text-espresso outline-none transition-colors placeholder:text-espresso/25 focus:border-(--ny-accent) focus:ring-2 focus:ring-(--ny-accent)/20"
                  />
                </label>
                <label className="flex-[1.4]">
                  <span className="mb-1.5 block text-xs font-medium tracking-wide text-taupe">
                    Год
                  </span>
                  <input
                    ref={yearRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="bday-year"
                    placeholder="1986"
                    aria-label="Год рождения"
                    value={date.year}
                    onChange={update("year", 4)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") calculate();
                    }}
                    className="ym-disable-keys h-14 w-full rounded-2xl border border-espresso/15 bg-parchment text-center font-serif text-2xl text-espresso outline-none transition-colors placeholder:text-espresso/25 focus:border-(--ny-accent) focus:ring-2 focus:ring-(--ny-accent)/20"
                  />
                </label>
              </div>
              {error && (
                <p role="alert" className="mt-3 text-sm text-(--ny-accent)">
                  {error}
                </p>
              )}
              <Button
                type="button"
                onClick={calculate}
                size="lg"
                className="mt-6 min-h-13 w-full rounded-2xl bg-(--ny-accent) text-base text-white transition-colors hover:bg-(--ny-deep)"
              >
                Узнать свой оберег
              </Button>
              <p className="mt-4 text-center text-[13px] leading-snug text-taupe">
                Игра по мотивам нумерологии — лёгкий способ выбрать украшения со
                смыслом. Дата никуда не отправляется: расчёт происходит в вашем
                браузере.
              </p>
            </>
          ) : (
            <div className="flex flex-col items-center py-8 text-center">
              <div className="ob-calc-spinner relative mb-5 grid size-16 place-items-center">
                <span className="absolute inset-0 rounded-full border-2 border-(--ny-accent)/15" />
                <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-(--ny-accent) motion-reduce:animate-none" />
                <SparklesIcon
                  className="size-6 text-(--ny-accent)"
                  aria-hidden="true"
                />
              </div>
              <p className="font-serif text-xl text-espresso">
                Складываем цифры вашей даты…
              </p>
              <p className="mt-2 text-sm text-taupe">
                День и месяц рождения плюс цифры {OBEREG_YEAR} года
              </p>
            </div>
          )}
        </div>
      )}

      {phase === "result" && reading && (
        <div ref={resultRef} className="scroll-mt-24">
          {sharedView && (
            <div className="mx-auto mb-6 max-w-xl rounded-2xl border border-(--ny-accent)/20 bg-white/90 p-4 text-center text-sm leading-snug text-espresso shadow-sm">
              Это чужая подборка — число {resultNumber}.{" "}
              <button
                type="button"
                onClick={reset}
                className="font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 hover:decoration-(--ny-accent)"
              >
                Рассчитайте своё число
              </button>
            </div>
          )}
          <div className="mx-auto max-w-3xl text-center">
            <p className="ny-eyebrow">
              {sharedView
                ? `Число ${OBEREG_YEAR} года в этой подборке`
                : `Ваше число ${OBEREG_YEAR} года`}
            </p>
            <div className="animate-in fade-in zoom-in-90 duration-500 fill-mode-backwards motion-reduce:animate-none">
              <span className="ob-result-number font-serif text-(--ny-accent)">
                {resultNumber}
              </span>
            </div>
            <h2 className="mt-2 font-serif text-3xl text-espresso sm:text-4xl">
              {reading.title}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-taupe">
              {reading.text}
            </p>
            {lifePath && (
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-taupe">
                Число жизненного пути — {lifePath.base}:{" "}
                {lifePathEssences[lifePath.base]}.
                {lifePath.master ? (
                  <span className="mt-1 block font-medium text-espresso/80">
                    {masterNumberNotes[lifePath.master]}.
                  </span>
                ) : null}
              </p>
            )}
          </div>

          <div className="mx-auto mt-10 max-w-4xl">
            <p className="mb-5 text-center font-serif text-xl text-espresso">
              {reading.wish}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {pickIds.slice(0, 3).map((id, index) => (
                <div
                  key={id}
                  className={index === 0 ? "col-span-2 sm:col-span-1" : ""}
                >
                  <PickCard
                    id={id}
                    data={data}
                    size="large"
                    index={index}
                    featured={index === 0}
                    badge={
                      id === YEAR_SYMBOL_ID
                        ? `Символ ${OBEREG_YEAR} года`
                        : undefined
                    }
                  />
                </div>
              ))}
            </div>
            {pickIds.length > 3 && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:grid-cols-4 sm:gap-4">
                {pickIds.slice(3).map((id, index) => (
                  <PickCard
                    key={id}
                    id={id}
                    data={data}
                    size="small"
                    index={index + 3}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="mx-auto mt-10 max-w-xl rounded-3xl border border-espresso/8 bg-white/90 p-6 text-center shadow-[0_24px_60px_-32px_rgba(127,45,38,0.35)] sm:p-8">
            {isCompleteSet ? (
              <p className="text-sm leading-relaxed text-taupe">
                Семь фигурок {sharedView ? "этой подборки" : "вашей подборки"}{" "}
                {picksTotal !== undefined && (
                  <>
                    —{" "}
                    <span className="font-medium text-espresso">
                      {formatPrice(picksTotal)}
                    </span>{" "}
                    —{" "}
                  </>
                )}
                ровно заполняют подарочный футляр-шкатулку: ни одной пустой
                ячейки.
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-taupe">
                Сейчас доступно {pickIds.length}{" "}
                {pluralFigurines(pickIds.length)} из{" "}
                {MIN_NEW_YEAR_ORNAMENT_QUANTITY}: для заказа нужно не меньше{" "}
                {MIN_NEW_YEAR_ORNAMENT_QUANTITY} фигурок — дополните набор в
                конфигураторе.
              </p>
            )}
            <Button
              asChild
              size="lg"
              className="mt-5 min-h-13 w-full rounded-2xl bg-(--ny-accent) text-base text-white transition-colors hover:bg-(--ny-deep)"
            >
              <TrackedLink
                href={configuratorHref}
                goal="obereg_to_configurator"
                goalParams={{ number: resultNumber, shared: sharedView }}
                beforeLeave
              >
                {isCompleteSet
                  ? sharedView
                    ? "Собрать такой набор"
                    : "Собрать мой набор"
                  : "Дополнить набор в конфигураторе"}
              </TrackedLink>
            </Button>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={share}
                className="min-h-12 flex-1 rounded-2xl border-espresso/15"
              >
                {copied ? (
                  <>
                    <CheckIcon className="size-4" aria-hidden="true" />
                    Ссылка скопирована
                  </>
                ) : (
                  <>
                    <Share2Icon className="size-4" aria-hidden="true" />
                    Поделиться
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={reset}
                className="min-h-12 flex-1 rounded-2xl border-espresso/15"
              >
                {sharedView ? "Узнать своё число" : "Рассчитать заново"}
              </Button>
            </div>
            <p className="mt-4 text-[13px] leading-snug text-taupe">
              Не откликается?{" "}
              <TrackedLink
                href={`${NEW_YEAR_PATH}#configurator`}
                goal="obereg_manual_configurator"
                goalParams={{ number: resultNumber, shared: sharedView }}
                beforeLeave
                className="text-espresso underline underline-offset-4 decoration-espresso/25 transition-colors hover:text-(--ny-accent)"
              >
                Соберите набор сами
              </TrackedLink>{" "}
              — в коллекции {ornaments.length}{" "}
              {pluralOrnaments(ornaments.length)} со смыслом.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
