"use client";

import type { LessonDetails, MobileCourse } from "@stariva/web-api/contract";
import { ArrowLeft, Circle, CircleCheck, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { accessErrorMessage, webApi } from "@/lib/web-api";
import {
  ErrorCard,
  formatTime,
  LoadingBlocks,
  MiniAppShell,
  ProgressLine,
  TopBar,
} from "../../miniapp-ui";
import { bindTelegramBack, telegramHaptic } from "../../telegram";

function coverUrl(cover: string) {
  return /^https?:\/\//.test(cover)
    ? cover
    : cover.startsWith("/")
      ? cover
      : `/${cover}`;
}

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "empty" }
  | {
      status: "ready";
      course: MobileCourse;
      /** null — курс куплен, но уроки ещё не опубликованы (предзаказ). */
      details: LessonDetails | null;
      resumeLessonId: string | null;
    };

export function MiniAppCourse({ slug }: { slug: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => bindTelegramBack(() => router.push("/miniapp")), [router]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt намеренно перезапускает загрузку после ошибки
  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    async function load() {
      try {
        const courses = await webApi.account.myCourses();
        const course = courses.courses.find((item) => item.slug === slug);
        if (!course) {
          if (active) setState({ status: "empty" });
          return;
        }
        const resumeLessonId =
          courses.resume?.slug === slug ? courses.resume.lessonId : null;
        const firstLessonId = resumeLessonId ?? course.firstLessonId;
        if (!firstLessonId) {
          if (active)
            setState({
              status: "ready",
              course,
              details: null,
              resumeLessonId: null,
            });
          return;
        }
        const details = await webApi.account.lessonDetails({
          slug,
          lessonId: firstLessonId,
        });
        if (active)
          setState({ status: "ready", course, details, resumeLessonId });
      } catch (error) {
        if (active) {
          setState({
            status: "error",
            message: accessErrorMessage(
              error,
              "Не удалось загрузить курс. Проверьте интернет.",
            ),
          });
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [slug, attempt]);

  if (state.status === "loading") {
    return (
      <MiniAppShell>
        <TopBar title="Мастер-класс" />
        <LoadingBlocks />
      </MiniAppShell>
    );
  }
  if (state.status === "error") {
    return (
      <MiniAppShell>
        <TopBar title="Мастер-класс" />
        <ErrorCard
          message={state.message}
          onRetry={() => setAttempt((value) => value + 1)}
        />
      </MiniAppShell>
    );
  }
  if (state.status === "empty") {
    return (
      <MiniAppShell>
        <TopBar title="Мастер-класс" />
        <div className="px-5 pt-6">
          <div className="rounded-[1.8rem] bg-white p-6 text-center ring-1 ring-espresso/8">
            <h2 className="font-serif text-2xl">Доступа к курсу нет</h2>
            <p className="mt-2 text-sm leading-relaxed text-taupe">
              Возможно, он куплен на другую почту. Выйдите и войдите по адресу,
              на который оформляли покупку.
            </p>
            <Link
              href="/miniapp"
              className="mt-5 inline-flex min-h-12 items-center rounded-2xl bg-terracotta px-5 text-sm font-semibold text-parchment"
            >
              К моим курсам
            </Link>
          </div>
        </div>
      </MiniAppShell>
    );
  }

  const { course, details, resumeLessonId } = state;
  const lessons = details?.lessons ?? [];
  const fallbackLessonId = course.firstLessonId ?? lessons[0]?.id ?? null;
  const incompleteLessonId =
    lessons.find((lesson) => !lesson.completed)?.id ?? null;
  const continueLessonId =
    resumeLessonId ?? incompleteLessonId ?? fallbackLessonId;
  const actionLabel = resumeLessonId
    ? "Продолжить просмотр"
    : incompleteLessonId
      ? course.completedLessons > 0
        ? "Продолжить просмотр"
        : "Начать просмотр"
      : "Смотреть снова";
  const percent = course.lessonCount
    ? Math.round((course.completedLessons / course.lessonCount) * 100)
    : 0;

  return (
    <MiniAppShell>
      <div className="relative">
        <div className="relative aspect-[4/3] w-full">
          <Image
            src={coverUrl(course.cover)}
            alt=""
            fill
            loading="eager"
            sizes="100vw"
            className="object-cover"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
        <Link
          href="/miniapp"
          aria-label="Назад к курсам"
          className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] flex size-12 items-center justify-center rounded-full bg-white/90 text-espresso shadow-sm"
        >
          <ArrowLeft className="size-5" />
        </Link>
      </div>
      <div className="relative -mt-7 rounded-t-[2rem] bg-parchment px-5 pb-8 pt-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-terracotta">
          Ваш онлайн-курс
        </p>
        <h1 className="mt-3 font-serif text-[2.7rem] leading-[.95]">
          {course.title}
        </h1>
        {course.lessonCount > 0 ? (
          <>
            <p className="mt-4 text-sm text-taupe">
              Прогресс: {course.completedLessons} из {course.lessonCount} уроков
              · {percent}%
            </p>
            <div className="mt-3">
              <ProgressLine value={percent} />
            </div>
          </>
        ) : null}
        {continueLessonId ? (
          <Link
            href={`/miniapp/workshops/${slug}/${continueLessonId}`}
            onClick={() => telegramHaptic("medium")}
            className="mt-6 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-terracotta text-base font-semibold text-parchment"
          >
            <Play className="size-5" fill="currentColor" />
            {actionLabel}
          </Link>
        ) : null}

        <section className="mt-8" aria-labelledby="lessons-title">
          <h2 id="lessons-title" className="font-serif text-2xl">
            Уроки курса
          </h2>
          <div className="mt-4 space-y-2">
            {lessons.length === 0 ? (
              <p className="rounded-2xl bg-white px-4 py-4 text-sm leading-relaxed text-taupe ring-1 ring-espresso/8">
                Курс оплачен. Уроки появятся здесь, как только начнётся курс.
              </p>
            ) : null}
            {lessons.map((lesson, index) => {
              const active = lesson.id === continueLessonId;
              return (
                <Link
                  key={lesson.id}
                  href={`/miniapp/workshops/${slug}/${lesson.id}`}
                  onClick={() => telegramHaptic("light")}
                  className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 ring-1 transition active:scale-[.99] ${
                    active
                      ? "bg-terracotta text-parchment ring-terracotta"
                      : "bg-white text-espresso ring-espresso/8"
                  }`}
                >
                  {lesson.completed ? (
                    <CircleCheck className="size-6 shrink-0" />
                  ) : (
                    <Circle className="size-6 shrink-0 opacity-45" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {index + 1}. {lesson.title}
                    </span>
                    {lesson.positionSeconds > 5 && !lesson.completed ? (
                      <span className="mt-1 block text-xs opacity-75">
                        Остановились на {formatTime(lesson.positionSeconds)}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-sm tabular-nums opacity-70">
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
