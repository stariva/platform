import Image from "next/image";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { NEW_YEAR_BUSINESS_PATH } from "@/lib/new-year";

export function BusinessSection() {
  return (
    <section className="ny-section" aria-labelledby="business-title">
      <div className="grid overflow-hidden rounded-[2rem] bg-(--ny-deep) text-white lg:grid-cols-[0.95fr_1.05fr]">
        <div className="relative min-h-72 lg:min-h-full">
          <Image
            src="/images/new-year/examples-tree.webp"
            alt="Новогодние фигурки Stariva на ёлке в тёплом интерьере"
            fill
            sizes="(max-width: 1024px) 100vw, 45vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent to-(--ny-deep)/35" />
        </div>
        <div className="p-7 sm:p-10 lg:p-12">
          <p className="ny-eyebrow text-white/62">Для кафе, отелей и салонов</p>
          <h2
            id="business-title"
            className="mt-3 font-serif text-4xl leading-tight sm:text-5xl"
          >
            Украсьте ёлку, которую увидят ваши гости
          </h2>
          <p className="mt-5 max-w-xl leading-relaxed text-white/74">
            Небьющиеся фигурки спокойно переносят людский поток, выглядят цельно
            без декоратора и подходят для ёлки в зале, витрины, ресепшна или
            фотозоны. На отдельной странице собрали сценарии для кофеен, отелей,
            ресторанов и шоурумов.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <TrackedLink
              href={NEW_YEAR_BUSINESS_PATH}
              goal="newyear_to_business"
              beforeLeave
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 text-sm font-medium text-(--ny-deep) transition-colors hover:bg-(--ny-paper)"
            >
              Смотреть раздел для бизнеса
            </TrackedLink>
            <p className="text-sm text-white/58">
              Минимум — один готовый набор или 7 отдельных фигурок
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
