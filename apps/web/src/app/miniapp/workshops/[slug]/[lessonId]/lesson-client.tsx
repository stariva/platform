"use client";

import type { LessonDetails } from "@stariva/web-api/contract";
import { ArrowLeft, Circle, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { accessErrorMessage, webApi } from "@/lib/web-api";
import { VideoPlayer } from "../../../../account/workshops/[slug]/[lessonId]/video-player";
import {
  ErrorCard,
  formatTime,
  LoadingBlocks,
  MiniAppShell,
} from "../../../miniapp-ui";
import { bindTelegramBack, telegramHaptic } from "../../../telegram";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; details: LessonDetails };

export function MiniAppLesson({
  slug,
  lessonId,
  watermark,
}: {
  slug: string;
  lessonId: string;
  watermark: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [seekRequest, setSeekRequest] = useState<{
    time: number;
    nonce: number;
  } | null>(null);
  const coursePath = `/miniapp/workshops/${slug}`;

  useEffect(
    () => bindTelegramBack(() => router.push(coursePath)),
    [router, coursePath],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt намеренно перезапускает загрузку после ошибки
  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    setSeekRequest(null);
    webApi.account
      .lessonDetails({ slug, lessonId })
      .then((details) => {
        if (active) setState({ status: "ready", details });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            status: "error",
            message: accessErrorMessage(
              error,
              "Не получилось открыть урок. Проверьте интернет.",
            ),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [slug, lessonId, attempt]);

  if (state.status === "loading") {
    return (
      <MiniAppShell>
        <div className="px-3">
          <div className="aspect-video w-full animate-pulse rounded-2xl bg-espresso" />
        </div>
        <LoadingBlocks />
      </MiniAppShell>
    );
  }

  if (state.status === "error") {
    return (
      <MiniAppShell>
        <div className="px-5 pt-[max(1rem,env(safe-area-inset-top))]">
          <Link
            href={coursePath}
            aria-label="Назад к курсу"
            className="inline-flex size-12 items-center justify-center rounded-full bg-white ring-1 ring-espresso/10"
          >
            <ArrowLeft className="size-5" />
          </Link>
        </div>
        <ErrorCard
          message={state.message}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      </MiniAppShell>
    );
  }

  const { details } = state;
  const index = details.lessons.findIndex((lesson) => lesson.id === lessonId);
  const next = details.lessons[index + 1];

  return (
    <MiniAppShell>
      <header className="flex items-center gap-2 px-3 pb-2 pt-[max(.5rem,env(safe-area-inset-top))]">
        <Link
          href={coursePath}
          aria-label="Назад к курсу"
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-espresso/10"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.18em] text-terracotta">
            {details.workshopTitle}
          </p>
          <h1 className="truncate text-sm font-medium text-espresso">
            {details.title}
          </h1>
        </div>
      </header>

      <div className="px-3">
        <VideoPlayer
          key={lessonId}
          slug={slug}
          lessonId={lessonId}
          initialPosition={details.positionSeconds}
          initialCompleted={details.completed}
          lessonTitle={details.title}
          nextLesson={next ? { id: next.id, title: next.title } : null}
          courseHref={coursePath}
          watermark={watermark}
          seekRequest={seekRequest}
        />
      </div>

      <div className="px-5 pb-8 pt-5">
        <p className="text-sm text-taupe">
          Урок {index + 1} из {details.lessons.length}
        </p>
        <h2 className="mt-2 font-serif text-3xl leading-none">
          {details.title}
        </h2>

        {details.chapters.length > 1 ? (
          <section className="mt-6" aria-labelledby="chapters-title">
            <h3
              id="chapters-title"
              className="text-sm font-semibold uppercase tracking-[0.14em] text-taupe"
            >
              Этапы урока
            </h3>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {details.chapters.map((chapter) => (
                <button
                  key={`${chapter.time}-${chapter.title}`}
                  type="button"
                  onClick={() => {
                    telegramHaptic("light");
                    setSeekRequest({ time: chapter.time, nonce: Date.now() });
                  }}
                  className="min-h-11 shrink-0 rounded-full bg-white px-4 text-sm ring-1 ring-espresso/10 active:bg-sand"
                >
                  {formatTime(chapter.time)} · {chapter.title}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-7" aria-labelledby="all-lessons-title">
          <h3 id="all-lessons-title" className="font-serif text-2xl">
            Все уроки
          </h3>
          <div className="mt-3 space-y-2">
            {details.lessons.map((lesson, lessonIndex) => {
              const active = lesson.id === lessonId;
              return (
                <Link
                  key={lesson.id}
                  href={`/miniapp/workshops/${slug}/${lesson.id}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 ring-1 ${
                    active
                      ? "bg-terracotta text-parchment ring-terracotta"
                      : "bg-white ring-espresso/8"
                  }`}
                >
                  {lesson.completed ? (
                    <CircleCheck className="size-5 shrink-0" />
                  ) : (
                    <Circle className="size-5 shrink-0 opacity-45" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {lessonIndex + 1}. {lesson.title}
                  </span>
                  <span className="text-xs tabular-nums opacity-70">
                    {formatTime(lesson.durationSeconds)}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </MiniAppShell>
  );
}
