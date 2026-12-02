"use client";

import {
  CheckIcon,
  RotateCcwIcon,
  Share2Icon,
  SparklesIcon,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { reachGoal } from "@/lib/analytics";
import {
  buildMeaningQuiz,
  lowerFirst,
  MEANING_QUIZ_PATH,
  MEANING_QUIZ_SIZE,
  type MeaningQuizOrnamentId,
  type MeaningQuizQuestion,
  meaningQuizOrnament,
  meaningQuizResultText,
  meaningQuizShareText,
  withoutFinalPunctuation,
} from "@/lib/meaning-quiz";
import { NEW_YEAR_PATH, ornamentImage, ornamentSlug } from "@/lib/new-year";
import { cn } from "@/lib/utils";

type Phase = "start" | "question" | "result";

const EMPTY_SLOT_KEYS = [
  "empty-a",
  "empty-b",
  "empty-c",
  "empty-d",
  "empty-e",
  "empty-f",
  "empty-g",
] as const;

const START_ORNAMENT_IDS: readonly MeaningQuizOrnamentId[] = [
  "bublik",
  "petukh",
  "varezhka",
  "star",
];

function targetOf(question: MeaningQuizQuestion) {
  return meaningQuizOrnament(question.targetId);
}

function optionState({
  answered,
  selected,
  correct,
}: {
  answered: boolean;
  selected: boolean;
  correct: boolean;
}) {
  if (!answered) return "idle";
  if (correct) return "correct";
  if (selected) return "wrong";
  return "muted";
}

function textOptionClass(state: ReturnType<typeof optionState>) {
  return cn(
    "min-h-14 w-full rounded-2xl border p-4 text-left text-sm leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--ny-accent)",
    state === "idle" &&
      "border-espresso/10 bg-white hover:border-(--ny-accent)/35 hover:bg-(--ny-paper)/55",
    state === "correct" && "border-emerald-700/35 bg-emerald-50 text-espresso",
    state === "wrong" && "border-(--ny-accent)/45 bg-(--ny-accent)/10",
    state === "muted" && "border-espresso/8 bg-white/60 opacity-55",
  );
}

function imageOptionClass(state: ReturnType<typeof optionState>) {
  return cn(
    "min-h-36 rounded-2xl border p-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-(--ny-accent)",
    state === "idle" &&
      "border-espresso/10 bg-white hover:border-(--ny-accent)/35 hover:bg-(--ny-paper)/55",
    state === "correct" && "border-emerald-700/35 bg-emerald-50",
    state === "wrong" && "border-(--ny-accent)/45 bg-(--ny-accent)/10",
    state === "muted" && "border-espresso/8 bg-white/60 opacity-55",
  );
}

function StartCard({ onStart }: { onStart: () => void }) {
  return (
    <div className="relative mx-auto w-full max-w-2xl overflow-hidden rounded-3xl border border-espresso/8 bg-white/90 p-6 text-center shadow-[0_24px_60px_-32px_rgba(127,45,38,0.35)] backdrop-blur sm:p-8">
      <div
        aria-hidden="true"
        className="mb-5 flex justify-center gap-2 sm:gap-3"
      >
        {START_ORNAMENT_IDS.map((id) => (
          <span
            key={id}
            className="grid size-16 place-items-center rounded-2xl bg-(--ny-paper) p-2 sm:size-20"
          >
            <Image
              src={ornamentImage(id)}
              alt=""
              width={96}
              height={96}
              className="h-full w-full object-contain"
            />
          </span>
        ))}
      </div>
      <div className="mb-4 flex items-center justify-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-full bg-(--ny-accent)/10 text-(--ny-accent)">
          <SparklesIcon className="size-4" aria-hidden="true" />
        </span>
        <h2 className="font-serif text-2xl text-espresso">Два вида вопросов</h2>
      </div>
      <p className="mx-auto max-w-lg text-sm leading-relaxed text-taupe sm:text-base">
        Иногда показываем фигурку и спрашиваем её смысл, иногда наоборот — по
        смыслу нужно найти образ. Всего {MEANING_QUIZ_SIZE} вопросов, без
        регистрации и подсказок из поиска.
      </p>
      <Button
        type="button"
        onClick={onStart}
        size="lg"
        className="mt-6 min-h-13 w-full rounded-2xl bg-(--ny-accent) text-base text-white transition-colors hover:bg-(--ny-deep) sm:w-auto sm:px-10"
      >
        Начать викторину
      </Button>
      <p className="mt-4 text-[13px] leading-snug text-taupe">
        Пример: «Что символизирует баранка?» — круг жизни, изобилие и
        гостеприимство.
      </p>
    </div>
  );
}

function QuestionCard({
  question,
  index,
  total,
  score,
  selectedId,
  onAnswer,
  onNext,
}: {
  question: MeaningQuizQuestion;
  index: number;
  total: number;
  score: number;
  selectedId: MeaningQuizOrnamentId | null;
  onAnswer: (id: MeaningQuizOrnamentId) => void;
  onNext: () => void;
}) {
  const target = targetOf(question);
  const answered = selectedId !== null;
  const correctAnswered = selectedId === question.targetId;
  const completed = index + (answered ? 1 : 0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl rounded-3xl border border-espresso/8 bg-white/90 p-5 shadow-[0_24px_60px_-32px_rgba(127,45,38,0.35)] backdrop-blur sm:p-7">
      <div className="flex items-center justify-between gap-4 text-[13px] font-medium text-taupe">
        <span>
          Вопрос {index + 1} из {total}
        </span>
        <span>Разгадано: {score}</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={completed}
        aria-label="Прогресс викторины"
        className="mt-3 h-2 overflow-hidden rounded-full bg-espresso/8"
      >
        <div
          className="h-full rounded-full bg-(--ny-accent) transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${(completed / total) * 100}%` }}
        />
      </div>

      {question.mode === "meaning" ? (
        <div className="mt-7 grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[190px_minmax(0,1fr)] sm:items-start sm:gap-6">
          <div className="grid size-24 place-items-center rounded-2xl bg-(--ny-paper) p-2 sm:row-span-2 sm:size-48 sm:rounded-3xl sm:p-5">
            <Image
              src={ornamentImage(question.targetId)}
              alt={`Новогодняя фигурка «${target.name}»`}
              width={190}
              height={190}
              className="h-full w-full object-contain"
              priority={index === 0}
            />
          </div>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="font-serif text-[22px] leading-tight text-espresso outline-none sm:col-start-2 sm:text-3xl"
          >
            Что символизирует {lowerFirst(target.name)}?
          </h2>
          <div className="col-span-2 mt-1 grid gap-2.5 sm:col-span-1 sm:col-start-2 sm:mt-0">
            {question.optionIds.map((id) => {
              const option = meaningQuizOrnament(id);
              const state = optionState({
                answered,
                selected: selectedId === id,
                correct: id === question.targetId,
              });
              return (
                <button
                  key={id}
                  type="button"
                  disabled={answered}
                  onClick={() => onAnswer(id)}
                  className={textOptionClass(state)}
                >
                  {withoutFinalPunctuation(option.meaning)}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-7">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="mx-auto max-w-2xl text-center font-serif text-2xl leading-tight text-espresso outline-none sm:text-3xl"
          >
            Какой образ — {lowerFirst(withoutFinalPunctuation(target.meaning))}?
          </h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {question.optionIds.map((id) => {
              const option = meaningQuizOrnament(id);
              const state = optionState({
                answered,
                selected: selectedId === id,
                correct: id === question.targetId,
              });
              return (
                <button
                  key={id}
                  type="button"
                  disabled={answered}
                  onClick={() => onAnswer(id)}
                  className={imageOptionClass(state)}
                >
                  <Image
                    src={ornamentImage(id)}
                    alt=""
                    width={128}
                    height={128}
                    className="mx-auto h-20 w-20 object-contain sm:h-24 sm:w-24"
                  />
                  <span className="mt-2 block text-sm font-medium leading-tight text-espresso">
                    {option.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div aria-live="polite" className="min-h-0">
        {answered && (
          <div
            className={cn(
              "mt-5 rounded-2xl border px-4 py-3 text-sm leading-relaxed",
              correctAnswered
                ? "border-emerald-700/25 bg-emerald-50 text-espresso"
                : "border-(--ny-accent)/25 bg-(--ny-accent)/8 text-espresso",
            )}
          >
            <span className="font-medium">
              {correctAnswered ? "Верно! " : "Не совсем. "}
            </span>
            {target.name} — {lowerFirst(target.meaning)}
          </div>
        )}
      </div>

      <Button
        type="button"
        onClick={onNext}
        disabled={!answered}
        size="lg"
        className="mt-5 min-h-12 w-full rounded-2xl bg-(--ny-accent) text-white transition-colors hover:bg-(--ny-deep) disabled:opacity-45"
      >
        {index + 1 === total ? "К результату" : "Следующий вопрос"}
      </Button>
    </div>
  );
}

function ResultCard({
  correctIds,
  onRestart,
}: {
  correctIds: MeaningQuizOrnamentId[];
  onRestart: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);
  const score = correctIds.length;
  const sevenIds = correctIds.slice(0, 7);
  const emptySlots = Math.max(0, 7 - sevenIds.length);
  const extraCorrect = correctIds.slice(7);
  const configuratorHref =
    sevenIds.length > 0
      ? `${NEW_YEAR_PATH}?ornaments=${sevenIds.map((id) => ornamentSlug(id)).join(",")}#configurator`
      : `${NEW_YEAR_PATH}#ornaments`;

  const share = async () => {
    const url = `${window.location.origin}${MEANING_QUIZ_PATH}`;
    const text = meaningQuizShareText(score);
    reachGoal("meaning_quiz_share", { score });
    if (navigator.share) {
      try {
        await navigator.share({ title: "Угадай смысл", text, url });
      } catch {
        return;
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      return;
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl text-center">
      <p className="ny-eyebrow">Викторина пройдена</p>
      <div className="animate-in fade-in zoom-in-95 duration-500 fill-mode-backwards motion-reduce:animate-none">
        <span className="font-serif text-[82px] leading-none tracking-[-0.04em] text-(--ny-accent) sm:text-[118px]">
          {score}
          <span className="text-[0.42em] text-espresso/45">
            {" "}
            / {MEANING_QUIZ_SIZE}
          </span>
        </span>
      </div>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="mt-3 font-serif text-3xl text-espresso outline-none sm:text-4xl"
      >
        Ты разгадал {score} из {MEANING_QUIZ_SIZE}
      </h2>
      <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-taupe">
        {meaningQuizResultText(score)}
      </p>

      <div className="mt-10 rounded-3xl border border-espresso/8 bg-white/90 p-5 shadow-[0_24px_60px_-32px_rgba(127,45,38,0.28)] sm:p-7">
        <h3 className="font-serif text-2xl text-espresso sm:text-3xl">
          Твоя семёрка
        </h3>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-taupe">
          {sevenIds.length >= 7
            ? "В футляр вошли первые семь разгаданных образов — готовая основа персонального набора."
            : sevenIds.length > 0
              ? "Разгаданные фигурки уже заняли свои ячейки. Остальные можно добавить в конфигураторе — теперь ты знаешь их смыслы."
              : "Пока ячейки пустые, но это легко исправить: пройди викторину ещё раз или выбери образы по смыслам в коллекции."}
        </p>
        {sevenIds.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {sevenIds.map((id, index) => {
              const ornament = meaningQuizOrnament(id);
              return (
                <figure
                  key={id}
                  className="rounded-2xl border border-espresso/8 bg-(--ny-paper) p-3 animate-in fade-in zoom-in-95 fill-mode-backwards motion-reduce:animate-none"
                  style={{ animationDelay: `${index * 70}ms` }}
                >
                  <Image
                    src={ornamentImage(id)}
                    alt={`${ornament.name} — ${ornament.meaning}`}
                    width={140}
                    height={140}
                    className="mx-auto h-24 w-24 object-contain"
                  />
                  <figcaption className="mt-2 text-sm font-medium leading-tight text-espresso">
                    {ornament.name}
                  </figcaption>
                </figure>
              );
            })}
            {EMPTY_SLOT_KEYS.slice(0, emptySlots).map((key, slot) => (
              <div
                key={key}
                className="grid min-h-36 place-items-center rounded-2xl border border-dashed border-espresso/18 bg-white/50 p-3 text-center"
              >
                <span className="text-xs leading-snug text-taupe">
                  Ячейка {sevenIds.length + slot + 1}
                  <span className="mt-1 block">выбрать в конфигураторе</span>
                </span>
              </div>
            ))}
          </div>
        )}
        {extraCorrect.length > 0 && (
          <p className="mt-4 text-[13px] leading-snug text-taupe">
            Ещё разгадано:{" "}
            {extraCorrect.map((id) => meaningQuizOrnament(id).name).join(" · ")}
            . Их тоже можно добавить к набору в конфигураторе.
          </p>
        )}
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button
            asChild
            size="lg"
            className="min-h-13 rounded-2xl bg-(--ny-accent) px-6 text-base text-white transition-colors hover:bg-(--ny-deep)"
          >
            <TrackedLink
              href={configuratorHref}
              goal="meaning_quiz_to_configurator"
              goalParams={{ score, correct: correctIds.length }}
              beforeLeave
            >
              {sevenIds.length >= 7
                ? "Собрать эту семёрку"
                : sevenIds.length > 0
                  ? "Дополнить семёрку"
                  : "Выбрать фигурки"}
            </TrackedLink>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={share}
            className="min-h-13 rounded-2xl border-espresso/15 px-6"
          >
            {copied ? (
              <>
                <CheckIcon className="size-4" aria-hidden="true" />
                Ссылка скопирована
              </>
            ) : (
              <>
                <Share2Icon className="size-4" aria-hidden="true" />
                Поделиться результатом
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onRestart}
            className="min-h-13 rounded-2xl border-espresso/15 px-6"
          >
            <RotateCcwIcon className="size-4" aria-hidden="true" />
            Пройти ещё раз
          </Button>
        </div>
      </div>
    </div>
  );
}

export function MeaningQuizGame() {
  const [phase, setPhase] = useState<Phase>("start");
  const [questions, setQuestions] = useState<MeaningQuizQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<MeaningQuizOrnamentId | null>(
    null,
  );
  const [correctIds, setCorrectIds] = useState<MeaningQuizOrnamentId[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  const question = questions[index];
  const score = correctIds.length;

  const scrollToGame = () => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    rootRef.current?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  const start = () => {
    const nextQuestions = buildMeaningQuiz(Date.now());
    setQuestions(nextQuestions);
    setIndex(0);
    setSelectedId(null);
    setCorrectIds([]);
    setPhase("question");
    reachGoal("meaning_quiz_start");
    scrollToGame();
  };

  const answer = (id: MeaningQuizOrnamentId) => {
    if (!question || selectedId) return;
    const correct = id === question.targetId;
    setSelectedId(id);
    if (correct) {
      setCorrectIds((current) => [...current, question.targetId]);
    }
    reachGoal("meaning_quiz_answer", {
      index: index + 1,
      mode: question.mode,
      correct,
      ornament: question.targetId,
    });
  };

  const next = () => {
    if (!selectedId) return;
    if (index + 1 >= questions.length) {
      setPhase("result");
      reachGoal("meaning_quiz_result", { score });
      scrollToGame();
      return;
    }
    setIndex((current) => current + 1);
    setSelectedId(null);
    scrollToGame();
  };

  return (
    <div ref={rootRef} id="game" className="w-full scroll-mt-24">
      {phase === "start" && <StartCard onStart={start} />}
      {phase === "question" && question && (
        <QuestionCard
          key={index}
          question={question}
          index={index}
          total={questions.length}
          score={score}
          selectedId={selectedId}
          onAnswer={answer}
          onNext={next}
        />
      )}
      {phase === "result" && (
        <ResultCard correctIds={correctIds} onRestart={start} />
      )}
    </div>
  );
}
