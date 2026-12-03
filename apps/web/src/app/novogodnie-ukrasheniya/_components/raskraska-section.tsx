import { TrackedLink } from "@/components/stariva/tracked-link";
import { RASKRASKA_FIGURE_COUNT, RASKRASKA_PATH } from "@/lib/raskraska";

const PREVIEW_FIGURES = [
  {
    src: "/images/new-year/matryoshka.svg",
    alt: "Матрёшка — контур раскраски",
    className: "-rotate-6 translate-y-2",
  },
  {
    src: "/images/new-year/samovar.svg",
    alt: "Самовар — контур раскраски",
    className: "z-10 -translate-y-2",
  },
  {
    src: "/winter_forest/snowman_qidi_plus5.svg",
    alt: "Снеговик — контур раскраски",
    className: "rotate-6 translate-y-2",
  },
] as const;

/**
 * Тизер игры-раскраски: бесплатная проба коллекции для тех, кто ещё не готов
 * к покупке. Контуры — те же векторные профили, по которым печатают фигурки,
 * поэтому секция работает и на вовлечение, и на сбор email через PDF-пак.
 */
export function RaskraskaSection() {
  return (
    <section className="bg-(--ny-paper)" aria-labelledby="raskraska-title">
      <div className="ny-section grid items-center gap-10 lg:grid-cols-2">
        <div className="relative mx-auto flex w-full max-w-md items-end justify-center px-6 pb-4 pt-10 lg:max-w-none">
          {PREVIEW_FIGURES.map((figure) => (
            <div
              key={figure.src}
              className={`relative w-1/3 overflow-hidden rounded-2xl border border-espresso/8 bg-white p-4 shadow-sm ${figure.className}`}
            >
              {/* biome-ignore lint/performance/noImgElement: векторный контур из public, оптимизация next/image не нужна */}
              <img
                src={figure.src}
                alt={figure.alt}
                width={200}
                height={300}
                className="h-auto w-full"
                loading="lazy"
              />
            </div>
          ))}
        </div>
        <div>
          <p className="ny-eyebrow">Бесплатно · для детей и взрослых</p>
          <h2 id="raskraska-title" className="ny-heading">
            Раскрасьте фигурки коллекции
          </h2>
          <p className="mt-5 leading-relaxed text-taupe">
            Это настоящие контуры — те самые векторные профили, по которым в
            мастерской печатают украшения. Красьте онлайн в фирменный
            красно-молочный узор или придумайте свой, а для печати заберите
            PDF-пак всех {RASKRASKA_FIGURE_COUNT} раскрасок — хватит на весь
            класс или семейный вечер.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <TrackedLink
              href={RASKRASKA_PATH}
              goal="raskraska_open"
              goalParams={{ source: "ny_page" }}
              className="inline-flex min-h-12 items-center rounded-full bg-(--ny-accent) px-7 text-sm font-medium text-white transition-colors hover:bg-(--ny-deep)"
            >
              Раскрасить онлайн →
            </TrackedLink>
            <span className="text-sm text-taupe">
              Печатайте дома, в детском саду или кружке — сколько нужно копий.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
