"use client";

import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GiftIcon,
  Share2Icon,
} from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { reachGoal } from "@/lib/analytics";
import {
  GIFT_BUDGETS,
  GIFT_RECIPIENTS,
  GIFT_WISHES,
  type GiftAnswers,
  type GiftBudget,
  type GiftRecipient,
  type GiftWish,
  giftAnswersParam,
  giftPickTitle,
  giftRecipient,
  giftSetComposition,
  giftSevenBlurb,
  parseGiftAnswersParam,
  parseGiftRecipientParam,
  parseStoredGiftResult,
  resolveGiftPick,
} from "@/lib/gift-picker";
import {
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  NEW_YEAR_PATH,
  type Ornament,
  ornamentImage,
  ornamentSlug,
  ornaments,
  pluralFigurines,
} from "@/lib/new-year";
import { formatPrice } from "@/lib/products";
import { cn } from "@/lib/utils";

/** Данные фигурки для подбора: статика коллекции плюс живой товар, если он есть. */
export interface GiftOrnamentData {
  slug: string;
  image: string;
  price?: number;
  currency?: string;
  purchasable: boolean;
}

export type GiftOrnamentMap = Partial<Record<Ornament["id"], GiftOrnamentData>>;

/** Данные готового набора: живой товар или статика коллекции. */
export interface GiftSetData {
  slug: string;
  image: string;
  price?: number;
  currency?: string;
  purchasable: boolean;
  href: string;
}

export type GiftSetMap = Record<string, GiftSetData | undefined>;

type Step = 1 | 2 | 3;
type Phase = Step | "result";

const STORAGE_KEY = "stariva:komu-obereg-result";

function readStoredResult() {
  try {
    return parseStoredGiftResult(window.sessionStorage.getItem(STORAGE_KEY));
  } catch {
    // sessionStorage недоступен — начинаем с первого вопроса
    return undefined;
  }
}

function ornamentMeta(id: Ornament["id"]) {
  return ornaments.find((item) => item.id === id);
}

function MiniOrnamentCard({
  id,
  data,
  index,
  wide,
}: {
  id: Ornament["id"];
  data: GiftOrnamentMap;
  index: number;
  /** Последняя нечётная карточка на телефоне — горизонтальная во всю ширину. */
  wide?: boolean;
}) {
  const meta = ornamentMeta(id);
  if (!meta) return null;
  return (
    <figure
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border border-espresso/8 bg-white p-3 shadow-[0_10px_30px_-18px_rgba(22,21,19,0.25)] transition-transform duration-300 animate-in fade-in zoom-in-95 fill-mode-backwards motion-reduce:animate-none",
        wide &&
          "col-span-2 flex-row items-center sm:col-span-1 sm:flex-col sm:items-stretch",
      )}
      style={{ animationDelay: `${80 + index * 60}ms` }}
    >
      <span
        className={cn(
          "relative block aspect-square overflow-hidden rounded-xl bg-(--ny-paper)",
          wide ? "w-2/5 shrink-0 sm:w-full" : "w-full",
        )}
      >
        <Image
          src={ornamentImage(id)}
          alt={`${meta.name} — ${meta.detail}`}
          fill
          sizes="(max-width: 640px) 30vw, 150px"
          className={cn(
            "object-contain transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none",
            wide ? "p-4 sm:p-2.5" : "p-2.5",
          )}
        />
      </span>
      <figcaption
        className={cn("flex flex-1 flex-col", wide ? "mt-0 pl-2" : "mt-2.5")}
      >
        <span className="text-sm font-medium text-espresso">{meta.name}</span>
        <span className="mt-1 flex-1 text-[12px] leading-snug text-taupe">
          {meta.meaning}
        </span>
        {data[id]?.purchasable &&
          data[id]?.price &&
          data[id]?.currency === "RUB" && (
            <span className="mt-1.5 text-[12px] font-medium text-espresso">
              {formatPrice(data[id]?.price ?? 0)}
            </span>
          )}
      </figcaption>
    </figure>
  );
}

function OptionButton({
  label,
  hint,
  onClick,
}: {
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-espresso/10 bg-white px-5 py-4 text-left transition-colors hover:border-(--ny-accent)/40 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ny-accent)"
    >
      <span className="min-w-0">
        <span className="block font-medium text-espresso">{label}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-taupe">
          {hint}
        </span>
      </span>
      <ChevronRightIcon
        className="size-4 shrink-0 text-(--ny-accent)/60"
        aria-hidden="true"
      />
    </button>
  );
}

export function GiftPicker({
  ornaments: ornamentData,
  sets,
}: {
  ornaments: GiftOrnamentMap;
  sets: GiftSetMap;
}) {
  const searchParams = useSearchParams();
  const sharedParam = searchParams.get("k");
  const shared = parseGiftAnswersParam(sharedParam);

  const [phase, setPhase] = useState<Phase>(1);
  const [answers, setAnswers] = useState<Partial<GiftAnswers>>({});
  const [sharedView, setSharedView] = useState(false);
  const [copied, setCopied] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const processedSharedParamRef = useRef<string | null>(null);

  // Без параметра показываем собственный результат текущей вкладки
  // из sessionStorage, иначе — первый вопрос или шаг по ?kto=.
  const showOwnFlow = useCallback(() => {
    const stored = readStoredResult();
    setSharedView(false);
    if (stored) {
      setAnswers(stored);
      setPhase("result");
      return;
    }
    const preset = parseGiftRecipientParam(
      new URLSearchParams(window.location.search).get("kto"),
    );
    setAnswers(preset ? { recipient: preset } : {});
    setPhase(preset ? 2 : 1);
  }, []);

  useEffect(() => {
    if (
      !parseGiftAnswersParam(
        new URLSearchParams(window.location.search).get("k"),
      )
    ) {
      showOwnFlow();
    }
  }, [showOwnFlow]);

  // Ссылка с результатом (?k=mame-lyubov-sredniy) — показываем чужую
  // подборку и зовём пройти три вопроса. При возврате на адрес без `k`
  // убираем чужую подборку.
  useEffect(() => {
    if (!shared) {
      if (processedSharedParamRef.current !== null) {
        processedSharedParamRef.current = null;
        showOwnFlow();
      }
      return;
    }
    if (processedSharedParamRef.current === sharedParam) return;
    processedSharedParamRef.current = sharedParam;
    setAnswers(shared);
    setSharedView(true);
    setPhase("result");
    reachGoal("gift_shared_result_view", { ...shared });
  }, [sharedParam, shared, showOwnFlow]);

  const availableIds = useMemo(
    () =>
      new Set(
        Object.entries(ornamentData)
          .filter(([, item]) => item?.purchasable)
          .map(([id]) => id as Ornament["id"]),
      ),
    [ornamentData],
  );
  const purchasableSetSlugs = useMemo(
    () =>
      new Set(
        Object.values(sets)
          .filter((item): item is GiftSetData => Boolean(item?.purchasable))
          .map((item) => item.slug),
      ),
    [sets],
  );

  const result = useMemo(() => {
    if (!answers.recipient || !answers.wish || !answers.budget) {
      return undefined;
    }
    return resolveGiftPick(
      {
        recipient: answers.recipient,
        wish: answers.wish,
        budget: answers.budget,
      },
      { availableIds, purchasableSetSlugs },
    );
  }, [answers, availableIds, purchasableSetSlugs]);

  const setProduct = result?.setSlug ? sets[result.setSlug] : undefined;
  const setComposition = result?.setSlug
    ? giftSetComposition(result.setSlug)
    : undefined;

  const sevenTotal = useMemo(() => {
    if (!result?.sevenComplete) return undefined;
    let total = 0;
    let count = 0;
    for (const id of result.sevenIds) {
      const product = ornamentData[id];
      if (product?.purchasable && product.price && product.currency === "RUB") {
        total += product.price;
        count += 1;
      }
    }
    return count === result.sevenIds.length && count > 0 ? total : undefined;
  }, [result, ornamentData]);

  const sevenConfiguratorHref = useMemo(() => {
    if (!result || result.sevenIds.length === 0) {
      return `${NEW_YEAR_PATH}#configurator`;
    }
    const slugs = result.sevenIds.map((id) => ornamentSlug(id)).join(",");
    return `${NEW_YEAR_PATH}?ornaments=${slugs}#configurator`;
  }, [result]);

  const sevenCount = result?.sevenIds.length ?? 0;
  const missingCount = Math.max(0, MIN_NEW_YEAR_ORNAMENT_QUANTITY - sevenCount);
  const sevenCountLabel = `${sevenCount} ${pluralFigurines(sevenCount)}`;
  const missingCountLabel = `${missingCount} ${pluralFigurines(missingCount)}`;

  // Пояснение относится к тому, что показано: у набора — его смысл,
  // у семёрки — фиксированный текст, только если состав не менялся.
  const resultBlurb = (() => {
    if (!result) return undefined;
    if (result.kind === "set" && setProduct && setComposition) {
      return setComposition.meaning;
    }
    if (result.sevenExact) {
      return giftSevenBlurb(result.recipient, result.wish);
    }
    return "Подобрали образы из тех, что сейчас можно заказать, — смысл каждой фигурки подписан на карточке.";
  })();

  const stepLabels = useMemo(() => {
    const labels: string[] = [];
    if (answers.recipient) {
      labels.push(giftRecipient(answers.recipient)?.short ?? "");
    }
    if (answers.wish) {
      labels.push(
        GIFT_WISHES.find((item) => item.id === answers.wish)?.label ?? "",
      );
    }
    return labels.filter(Boolean).join(" · ");
  }, [answers]);

  const scrollToResult = () => {
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);
  };

  const pick = <K extends keyof GiftAnswers>(key: K, value: GiftAnswers[K]) => {
    reachGoal("gift_step", { step: key, value });
    const next = { ...answers, [key]: value };
    setAnswers(next);
    if (key === "recipient") {
      setPhase(2);
      return;
    }
    if (key === "wish") {
      setPhase(3);
      return;
    }
    setSharedView(false);
    setPhase("result");
    reachGoal("gift_result", {
      recipient: next.recipient,
      wish: next.wish,
      budget: next.budget,
    });
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // sessionStorage недоступен — результат останется в состоянии вкладки
    }
    // Своя подборка живёт в sessionStorage: `?k=` в адресе — признак чужой
    // ссылки, с ним обновление страницы показало бы её как чужую.
    const url = new URL(window.location.href);
    url.searchParams.delete("k");
    url.searchParams.delete("kto");
    processedSharedParamRef.current = null;
    window.history.replaceState(null, "", url);
    scrollToResult();
  };

  const share = async () => {
    if (!result) return;
    const url = new URL(window.location.href);
    url.searchParams.set("k", giftAnswersParam(result));
    url.searchParams.delete("kto");
    const text = `Мой подарок-оберег — ${giftPickTitle(result).toLowerCase()}. А кому подберёте вы? Три вопроса — и готовый подарок.`;
    reachGoal("gift_share", { ...result });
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
    setPhase(1);
    setAnswers({});
    setSharedView(false);
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // sessionStorage недоступен — пропускаем
    }
    processedSharedParamRef.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete("k");
    url.searchParams.delete("kto");
    window.history.replaceState(null, "", url);
  };

  const questionCard = (
    step: Step,
    title: string,
    options: readonly { id: string; label: string; hint: string }[],
    onPick: (id: string) => void,
  ) => (
    <div className="mx-auto w-full max-w-xl rounded-3xl border border-espresso/8 bg-white/90 p-6 shadow-[0_24px_60px_-32px_rgba(127,45,38,0.35)] backdrop-blur sm:p-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-full bg-(--ny-accent)/10 text-(--ny-accent)">
            <GiftIcon className="size-4" aria-hidden="true" />
          </span>
          <h2 className="font-serif text-2xl text-espresso">{title}</h2>
        </div>
        <span className="text-xs font-medium tracking-wide text-taupe">
          {step} из 3
        </span>
      </div>
      <div
        className="mb-5 flex gap-1.5"
        role="progressbar"
        aria-valuenow={step}
        aria-valuemin={1}
        aria-valuemax={3}
        aria-label={`Вопрос ${step} из 3`}
      >
        {[1, 2, 3].map((item) => (
          <span
            key={item}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              item <= step ? "bg-(--ny-accent)" : "bg-espresso/10",
            )}
          />
        ))}
      </div>
      {stepLabels && (
        <p className="mb-3 text-[13px] text-taupe">{stepLabels}</p>
      )}
      <div className="flex flex-col gap-2.5">
        {options.map((option) => (
          <OptionButton
            key={option.id}
            label={option.label}
            hint={option.hint}
            onClick={() => onPick(option.id)}
          />
        ))}
      </div>
      {step > 1 && (
        <button
          type="button"
          onClick={() => setPhase((step - 1) as Step)}
          className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-taupe transition-colors hover:text-espresso"
        >
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
          Назад
        </button>
      )}
    </div>
  );

  return (
    <div id="game" className="w-full scroll-mt-24">
      {phase === 1 &&
        questionCard(1, "Кому дарите?", GIFT_RECIPIENTS, (id) =>
          pick("recipient", id as GiftRecipient),
        )}
      {phase === 2 &&
        questionCard(2, "Что пожелать?", GIFT_WISHES, (id) =>
          pick("wish", id as GiftWish),
        )}
      {phase === 3 &&
        questionCard(3, "Какой бюджет?", GIFT_BUDGETS, (id) =>
          pick("budget", id as GiftBudget),
        )}

      {phase === "result" && result && (
        <div ref={resultRef} className="scroll-mt-24">
          {sharedView && (
            <div className="mx-auto mb-6 max-w-xl rounded-2xl border border-(--ny-accent)/20 bg-white/90 p-4 text-center text-sm leading-snug text-espresso shadow-sm">
              Эта подборка собрана по чужим ответам.{" "}
              <button
                type="button"
                onClick={reset}
                className="font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 hover:decoration-(--ny-accent)"
              >
                Ответить на три вопроса сами
              </button>
            </div>
          )}

          <div className="mx-auto max-w-3xl text-center">
            <p className="ny-eyebrow">
              {sharedView ? "Подарок-оберег по ответам" : "Ваш подарок-оберег"}
            </p>
            <h2 className="mt-2 font-serif text-3xl text-espresso sm:text-4xl">
              {giftPickTitle(result)}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-taupe">
              {resultBlurb}
            </p>
          </div>

          {result.kind === "set" && setProduct && setComposition ? (
            <div className="mx-auto mt-10 max-w-2xl">
              <div className="animate-in fade-in zoom-in-95 duration-500 fill-mode-backwards overflow-hidden rounded-3xl border border-espresso/8 bg-white shadow-[0_24px_60px_-32px_rgba(127,45,38,0.35)] motion-reduce:animate-none">
                <div className="grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <span className="relative block aspect-square bg-(--ny-paper) sm:aspect-auto">
                    <Image
                      src={
                        setProduct.image ||
                        (setComposition.ids[0]
                          ? ornamentImage(setComposition.ids[0])
                          : "/placeholder.jpg")
                      }
                      alt={`Набор «${setComposition.name}» — ${setComposition.meaning}`}
                      fill
                      sizes="(max-width: 640px) 100vw, 320px"
                      className="object-cover"
                    />
                  </span>
                  <div className="flex flex-col p-6 sm:p-7">
                    <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-taupe">
                      Рекомендуем готовый набор
                    </p>
                    <h3 className="mt-2 font-serif text-2xl text-espresso">
                      «{setComposition.name}»
                    </h3>
                    <p className="mt-2 text-[13px] leading-snug text-espresso/80">
                      Внутри — {setComposition.count}{" "}
                      {pluralFigurines(setComposition.count)}:{" "}
                      {setComposition.ids
                        .map((id) => ornamentMeta(id)?.name)
                        .filter(Boolean)
                        .join(", ")
                        .toLowerCase()}
                      .
                    </p>
                    {setProduct.purchasable &&
                      setProduct.price &&
                      setProduct.currency === "RUB" && (
                        <p className="mt-4 text-lg font-medium text-espresso">
                          {formatPrice(setProduct.price)}
                        </p>
                      )}
                    <Button
                      asChild
                      size="lg"
                      className="mt-5 min-h-13 w-full rounded-2xl bg-(--ny-accent) text-base text-white transition-colors hover:bg-(--ny-deep)"
                    >
                      <TrackedLink
                        href={setProduct.href}
                        goal="gift_to_product"
                        goalParams={{
                          set: setProduct.slug,
                          ...result,
                        }}
                        beforeLeave
                      >
                        Смотреть набор
                      </TrackedLink>
                    </Button>
                  </div>
                </div>
              </div>
              <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-espresso/8 bg-white/90 p-5 text-center">
                <p className="text-sm leading-relaxed text-taupe">
                  {result.sevenComplete
                    ? "Хотите личный состав? Мы подобрали и семёрку по вашим ответам — её можно собрать по отдельным фигуркам"
                    : `Хотите личный состав? Из подборки по вашим ответам сейчас доступно ${sevenCountLabel} — в конфигураторе добавьте ещё ${missingCountLabel} на выбор до минимального заказа`}
                  {sevenTotal !== undefined && (
                    <>
                      {" "}
                      за{" "}
                      <span className="font-medium text-espresso">
                        {formatPrice(sevenTotal)}
                      </span>
                    </>
                  )}
                  .
                </p>
                <Button
                  asChild
                  variant="outline"
                  className="mt-4 min-h-12 w-full rounded-2xl border-espresso/15"
                >
                  <TrackedLink
                    href={sevenConfiguratorHref}
                    goal="gift_to_configurator"
                    goalParams={{ ...result, alternative: true }}
                    beforeLeave
                  >
                    {result.sevenComplete
                      ? "Собрать эту семёрку"
                      : "Дополнить до семи"}
                  </TrackedLink>
                </Button>
              </div>
            </div>
          ) : (
            <div className="mx-auto mt-10 max-w-4xl">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                {result.sevenIds.map((id, index) => (
                  <MiniOrnamentCard
                    key={id}
                    id={id}
                    data={ornamentData}
                    index={index}
                    wide={
                      index === result.sevenIds.length - 1 &&
                      result.sevenIds.length % 2 === 1
                    }
                  />
                ))}
              </div>
              <div className="mx-auto mt-8 max-w-xl rounded-3xl border border-espresso/8 bg-white/90 p-6 text-center shadow-[0_24px_60px_-32px_rgba(127,45,38,0.35)] sm:p-8">
                {result.sevenComplete ? (
                  <p className="text-sm leading-relaxed text-taupe">
                    Семь фигурок{" "}
                    {sharedView ? "этой подборки" : "вашей подборки"}
                    {sevenTotal !== undefined && (
                      <>
                        {" "}
                        —{" "}
                        <span className="font-medium text-espresso">
                          {formatPrice(sevenTotal)}
                        </span>
                      </>
                    )}
                    . Они ровно входят в подарочный футляр-шкатулку, без пустых
                    ячеек. Футляр добавляется по желанию на следующем шаге.
                  </p>
                ) : (
                  <p className="text-sm leading-relaxed text-taupe">
                    Сейчас к заказу доступно только {sevenCountLabel} из этой
                    подборки, а минимальный заказ — семь. Дополните состав в
                    конфигураторе ещё {missingCountLabel} на выбор или выберите
                    готовый набор коллекции.
                  </p>
                )}
                <Button
                  asChild
                  size="lg"
                  className="mt-5 min-h-13 w-full rounded-2xl bg-(--ny-accent) text-base text-white transition-colors hover:bg-(--ny-deep)"
                >
                  <TrackedLink
                    href={sevenConfiguratorHref}
                    goal="gift_to_configurator"
                    goalParams={{ ...result }}
                    beforeLeave
                  >
                    {result.sevenComplete
                      ? "Собрать этот набор"
                      : "Дополнить до семи"}
                  </TrackedLink>
                </Button>
                <p className="mt-4 text-[13px] leading-snug text-taupe">
                  Или посмотрите{" "}
                  <TrackedLink
                    href={NEW_YEAR_PATH}
                    goal="gift_ready_sets"
                    goalParams={{ ...result }}
                    beforeLeave
                    className="text-espresso underline underline-offset-4 decoration-espresso/25 transition-colors hover:text-(--ny-accent)"
                  >
                    готовые наборы коллекции
                  </TrackedLink>
                  .
                </p>
              </div>
            </div>
          )}

          <div className="mx-auto mt-6 max-w-xl">
            <div className="flex flex-col gap-2 sm:flex-row">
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
                    Поделиться подбором
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={reset}
                className="min-h-12 flex-1 rounded-2xl border-espresso/15"
              >
                {sharedView ? "Ответить самому" : "Подобрать заново"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
