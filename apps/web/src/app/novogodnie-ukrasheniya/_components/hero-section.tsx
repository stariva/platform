import Image from "next/image";
import Link from "next/link";
import { NewYearCountdown } from "@/components/stariva/new-year-countdown";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { CATCH_GAME_PATH } from "@/lib/catch-game";
import { GIFT_PICKER_PATH } from "@/lib/gift-picker";
import { MEANING_QUIZ_PATH } from "@/lib/meaning-quiz";
import { NEW_YEAR_MATERIAL_COPY } from "@/lib/new-year";
import { OBEREG_PATH, OBEREG_YEAR } from "@/lib/obereg";
import {
  isOrderDeadlinePassed,
  ORDER_DEADLINE_LABEL,
} from "@/lib/order-deadline";
import { TREE_GAME_PATH } from "@/lib/tree-dressing";
import { NewYearHeroMedia } from "./new-year-hero-media";

export function HeroSection({
  setPrice,
  ornamentPrice,
}: {
  setPrice?: string;
  ornamentPrice?: string;
}) {
  const deadlinePassed = isOrderDeadlinePassed();

  return (
    <>
      <section className="ny-hero" aria-labelledby="new-year-title">
        {/* На телефоне порядок задают order-*: заголовок, цена и кнопки —
            сразу на первом экране, затем медиа-коллаж и описание. */}
        <div className="ny-hero-copy">
          <div className="order-1 flex flex-col items-start">
            <nav
              aria-label="Хлебные крошки"
              className="mb-5 flex flex-wrap items-center gap-2 text-xs text-taupe"
            >
              <Link
                href="/catalog"
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
              >
                Каталог
              </Link>
              <span aria-hidden="true">/</span>
              <span>Новогодние украшения</span>
            </nav>
            <p className="ny-eyebrow">
              Stariva · Новогодние наборы к 2027 году
            </p>
            <h1 id="new-year-title" className="ny-hero-title">
              <span className="sr-only">Новогодние украшения </span>
              Русская
              <br />
              <span>сказка</span>
            </h1>
            <p className="mt-4 inline-flex items-center rounded-full bg-(--ny-accent) px-3.5 py-1.5 text-[13px] font-medium text-white">
              Символ 2027 года — Красная Коза — уже в коллекции
            </p>
            {(setPrice || ornamentPrice) && (
              <p className="mt-4 font-serif text-2xl text-espresso">
                {setPrice && <>Наборы {setPrice}</>}
                {setPrice && ornamentPrice && (
                  <span className="text-taupe"> · </span>
                )}
                {ornamentPrice && (
                  <span className="text-lg text-taupe">
                    фигурки {ornamentPrice}
                  </span>
                )}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild size="lg" className="min-h-12 px-4 sm:px-6">
                <a href="#configurator">Выбрать набор</a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="min-h-12 px-4 sm:px-6"
              >
                <a href="#ornaments">Фигурки по отдельности</a>
              </Button>
            </div>
            {/* Дедлайн сезонной отправки выключается сам по московской дате. */}
            <p className="mt-4 max-w-md text-[13px] leading-snug text-taupe">
              {deadlinePassed ? (
                <>
                  Изготовим за 2–4 дня, доставка Ozon. До Нового года{" "}
                  <NewYearCountdown />.
                </>
              ) : (
                <>
                  <span className="font-medium text-espresso">
                    Закажите до {ORDER_DEADLINE_LABEL}
                  </span>{" "}
                  — успеем изготовить и отправить к празднику. До Нового года{" "}
                  <NewYearCountdown />.
                </>
              )}
            </p>
            <div className="mt-5 max-w-md rounded-2xl border border-(--ny-accent)/20 bg-white/75 p-4">
              <p className="text-sm font-medium text-espresso">
                Не знаете, какие фигурки выбрать?
              </p>
              <TrackedLink
                href={CATCH_GAME_PATH}
                goal="newyear_to_catch_game"
                beforeLeave
                className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 hover:decoration-(--ny-accent)"
              >
                Сыграть в турнирную ловилку «Поймай, они не бьются!» →
              </TrackedLink>
              <TrackedLink
                href={OBEREG_PATH}
                goal="newyear_to_obereg"
                beforeLeave
                className="inline-flex min-h-11 items-center text-sm font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 hover:decoration-(--ny-accent)"
              >
                Подобрать оберег {OBEREG_YEAR} года по дате рождения →
              </TrackedLink>
              <TrackedLink
                href={TREE_GAME_PATH}
                goal="newyear_to_tree_game"
                beforeLeave
                className="inline-flex min-h-11 items-center text-sm font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 hover:decoration-(--ny-accent)"
              >
                Нарядить виртуальную ёлку со смыслом →
              </TrackedLink>
              <TrackedLink
                href={GIFT_PICKER_PATH}
                goal="newyear_to_gift_picker"
                beforeLeave
                className="inline-flex min-h-11 items-center text-sm font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 hover:decoration-(--ny-accent)"
              >
                Подобрать оберег в подарок за три вопроса →
              </TrackedLink>
              <TrackedLink
                href={MEANING_QUIZ_PATH}
                goal="newyear_to_meaning_quiz"
                beforeLeave
                className="inline-flex min-h-11 items-center text-sm font-medium text-(--ny-accent) underline underline-offset-4 decoration-(--ny-accent)/30 hover:decoration-(--ny-accent)"
              >
                Угадать смысл 16 образов в викторине →
              </TrackedLink>
            </div>
          </div>
          <div className="order-3 flex flex-col items-start">
            <p className="mt-5 max-w-md text-base leading-relaxed text-taupe xl:text-lg">
              Готовые наборы ёлочных украшений с народными орнаментами:
              красно-молочная «Русская сказка» и сине-белый «Зимний лес».
              Выберите близкий сердцу состав, добавьте подарочный
              футляр-шкатулку — и тёплый семейный подарок собран.
            </p>
            <figure className="mt-5 flex max-w-md items-center gap-3 rounded-2xl border border-espresso/10 bg-(--ny-paper) p-2.5 pr-4">
              <span className="relative size-24 shrink-0 overflow-hidden rounded-xl sm:size-28">
                <Image
                  src="/images/new-year/macro-hands.webp"
                  alt="Макро-фото новогодней фигурки в руке: виден масштаб относительно пальцев и матовая красно-молочная фактура"
                  fill
                  sizes="(max-width: 640px) 96px, 112px"
                  className="object-cover"
                />
              </span>
              <figcaption className="text-[13px] leading-snug text-espresso sm:text-sm">
                {NEW_YEAR_MATERIAL_COPY}
              </figcaption>
            </figure>
            <p className="mt-6 text-xs tracking-wide text-taupe">
              Авторская коллекция Ольги Карпычевой · вдохновлена русской домовой
              резьбой и вышивкой
            </p>
          </div>
        </div>
        <figure className="ny-hero-art order-2">
          <NewYearHeroMedia />
          <figcaption className="sr-only">
            Ёлочный шар, резной наличник, балалайка, петух и баранка.
          </figcaption>
        </figure>
      </section>
      <div className="ny-ribbon">
        <span>Высота фигурок 8–10 см</span>
        <span aria-hidden="true">✳</span>
        <span>Лёгкие и небьющиеся · с подвесами</span>
        <span aria-hidden="true">✳</span>
        <span>Изготовим за 2–4 дня · доставка Ozon обычно около 150 ₽</span>
      </div>
    </>
  );
}
