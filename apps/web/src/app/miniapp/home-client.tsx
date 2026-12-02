"use client";

import type { MobileCourses } from "@stariva/web-api/contract";
import { ArrowRight, LogOut, Play, RefreshCw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { signOut } from "@/lib/auth/client";
import { accessErrorMessage, webApi } from "@/lib/web-api";
import {
  ErrorCard,
  LoadingBlocks,
  MiniAppShell,
  ProgressLine as Progress,
  TopBar,
} from "./miniapp-ui";
import { embeddedFrameHeaders, openExternal, telegramHaptic } from "./telegram";

function coverUrl(cover: string) {
  return /^https?:\/\//.test(cover)
    ? cover
    : cover.startsWith("/")
      ? cover
      : `/${cover}`;
}

export function MiniAppHome({
  user,
}: {
  user: { id: string; name: string; email: string };
}) {
  const router = useRouter();
  const [data, setData] = useState<MobileCourses | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt намеренно перезапускает загрузку после ошибки
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    webApi.account
      .myCourses()
      .then((courses) => {
        if (active) setData(courses);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            accessErrorMessage(
              cause,
              "Проверьте интернет и попробуйте ещё раз.",
            ),
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    telegramHaptic("light");
    const failed = await signOut({
      fetchOptions: { headers: embeddedFrameHeaders() },
    }).then(
      () => false,
      () => true,
    );
    if (failed) {
      setSigningOut(false);
      telegramHaptic("error");
      return;
    }
    router.replace("/miniapp");
    router.refresh();
  }, [router, signingOut]);
  const courses = data?.courses ?? [];
  const resume = data?.resume;
  const resumeCourse = courses.find((course) => course.slug === resume?.slug);

  return (
    <MiniAppShell>
      <TopBar
        title="Мои мастер-классы"
        subtitle={`Здравствуйте, ${user.name || "друг"} — продолжим с того места, где остановились`}
        action={
          <button
            type="button"
            aria-label="Обновить"
            onClick={() => {
              telegramHaptic("light");
              retry();
            }}
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-espresso ring-1 ring-espresso/10"
          >
            <RefreshCw className="size-5" />
          </button>
        }
      />
      {loading ? (
        <LoadingBlocks />
      ) : error ? (
        <ErrorCard message={error} onRetry={retry} />
      ) : null}
      {!loading && !error && data ? (
        <div className="px-5 pt-5">
          {resume && resumeCourse ? (
            <section aria-labelledby="resume-title">
              <h2 id="resume-title" className="font-serif text-2xl">
                Продолжить просмотр
              </h2>
              <Link
                href={`/miniapp/workshops/${resume.slug}/${resume.lessonId}`}
                onClick={() => telegramHaptic("medium")}
                className="relative mt-3 block overflow-hidden rounded-[1.8rem] bg-espresso text-parchment shadow-lg"
              >
                <Image
                  src={coverUrl(resumeCourse.cover)}
                  alt=""
                  fill
                  loading="eager"
                  sizes="100vw"
                  className="object-cover opacity-35"
                />
                <span className="relative block bg-gradient-to-t from-black/85 via-black/35 to-transparent p-5 pt-28">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-parchment/70">
                    {resume.workshopTitle}
                  </span>
                  <strong className="mt-2 block font-serif text-3xl leading-none">
                    {resume.lessonTitle}
                  </strong>
                  <span className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-parchment px-5 text-sm font-semibold text-espresso">
                    <Play className="size-4" fill="currentColor" /> Смотреть
                    дальше
                  </span>
                </span>
              </Link>
            </section>
          ) : null}

          <section aria-labelledby="courses-title" className="mt-8">
            <div className="flex items-end justify-between gap-3">
              <h2 id="courses-title" className="font-serif text-2xl">
                Купленные курсы
              </h2>
              <button
                type="button"
                onClick={() => openExternal("https://stariva.ru/workshops")}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-terracotta"
              >
                Каталог <ArrowRight className="size-4" />
              </button>
            </div>
            {courses.length ? (
              <div className="mt-4 space-y-4">
                {courses.map((course) => {
                  const percent = course.lessonCount
                    ? Math.round(
                        (course.completedLessons / course.lessonCount) * 100,
                      )
                    : 0;
                  return (
                    <Link
                      key={course.slug}
                      href={`/miniapp/workshops/${course.slug}`}
                      onClick={() => telegramHaptic("light")}
                      className="block rounded-[1.8rem] bg-white p-3 shadow-sm ring-1 ring-espresso/8 transition active:scale-[.99]"
                    >
                      <span className="flex gap-4">
                        <Image
                          src={coverUrl(course.cover)}
                          alt=""
                          width={112}
                          height={112}
                          sizes="112px"
                          className="size-28 shrink-0 rounded-[1.25rem] object-cover"
                        />
                        <span className="min-w-0 flex-1 py-1">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-terracotta">
                            Видеокурс
                          </span>
                          <strong className="mt-1 block font-serif text-[1.65rem] leading-none">
                            {course.title}
                          </strong>
                          <span className="mt-2 block text-sm text-taupe">
                            {course.completedLessons} из {course.lessonCount}{" "}
                            уроков · {percent}%
                          </span>
                        </span>
                      </span>
                      <span className="mt-3 block">
                        <Progress value={percent} />
                      </span>
                      <span className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-terracotta text-sm font-semibold text-parchment">
                        <Play className="size-4" fill="currentColor" />
                        {course.completedLessons
                          ? "Продолжить"
                          : "Начать просмотр"}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4 rounded-[1.8rem] bg-white p-6 text-center ring-1 ring-espresso/8">
                <h3 className="font-serif text-2xl">Пока здесь пусто</h3>
                <p className="mt-2 text-sm leading-relaxed text-taupe">
                  Этот аккаунт вошёл, но купленных мастер-классов на нём нет.
                  Проверьте, та ли это почта, или выберите курс на сайте.
                </p>
                <button
                  type="button"
                  onClick={() => openExternal("https://stariva.ru/workshops")}
                  className="mt-5 min-h-12 rounded-2xl bg-terracotta px-5 text-sm font-semibold text-parchment"
                >
                  Выбрать мастер-класс
                </button>
              </div>
            )}
          </section>

          <footer className="mt-8 border-t border-espresso/8 pt-5 text-center">
            <p className="text-xs text-taupe">Вы вошли как {user.email}</p>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-espresso disabled:opacity-50"
            >
              <LogOut className="size-4" />
              {signingOut ? "Выходим…" : "Выйти и сменить почту"}
            </button>
          </footer>
        </div>
      ) : null}
    </MiniAppShell>
  );
}
