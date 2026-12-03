import Image from "next/image";
import Link from "next/link";
import {
  NEW_YEAR_BUSINESS_PATH,
  NEW_YEAR_IMAGE,
  NEW_YEAR_PATH,
} from "@/lib/new-year";
import { RASKRASKA_PATH } from "@/lib/raskraska";

export function NewYearTeaser() {
  return (
    <section
      className="mx-auto max-w-360 px-5 py-12 lg:px-12"
      aria-labelledby="new-year-teaser-title"
    >
      <Link
        href={NEW_YEAR_PATH}
        className="group grid overflow-hidden rounded-2xl bg-sand focus-visible:outline-2 focus-visible:outline-offset-4 md:grid-cols-2"
      >
        <div className="relative min-h-80 md:min-h-104 lg:min-h-112">
          <Image
            src={NEW_YEAR_IMAGE}
            alt="Коллекция ёлочных украшений в красных и молочных оттенках"
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"
          />
        </div>
        <div className="flex flex-col justify-center gap-5 p-8 lg:p-12">
          <p className="text-xs uppercase tracking-[0.15em] text-taupe">
            Новогодняя коллекция
          </p>
          <h2
            id="new-year-teaser-title"
            className="font-serif text-4xl text-espresso lg:text-5xl"
          >
            Русская сказка
            <br />
            на вашей ёлке
          </h2>
          <p className="max-w-md text-taupe">
            Готовые наборы украшений с народными орнаментами — для своей ёлки и
            тёплых подарков.
          </p>
          <span className="text-sm text-espresso underline underline-offset-4">
            Выбрать набор →
          </span>
        </div>
      </Link>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-espresso/10 bg-white px-5 py-4">
          <p className="text-sm text-espresso/78">
            Детям и воспитателям: бесплатная раскраска с настоящими контурами
            фигурок — онлайн и PDF для печати.
          </p>
          <Link
            href={RASKRASKA_PATH}
            className="inline-flex min-h-11 items-center text-sm font-medium text-espresso underline underline-offset-4"
          >
            Раскрасить «Русскую сказку» →
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-espresso/10 bg-white px-5 py-4">
          <p className="text-sm text-espresso/78">
            Кофейня, отель или салон? Фигурки не бьются и подходят для гостевой
            ёлки.
          </p>
          <Link
            href={NEW_YEAR_BUSINESS_PATH}
            className="inline-flex min-h-11 items-center text-sm font-medium text-espresso underline underline-offset-4"
          >
            Раздел для бизнеса →
          </Link>
        </div>
      </div>
    </section>
  );
}
