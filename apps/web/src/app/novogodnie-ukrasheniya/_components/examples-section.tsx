import Image from "next/image";
import { NEW_YEAR_EXAMPLES } from "./data";

export function ExamplesSection() {
  return (
    <section
      id="examples"
      className="ny-section"
      aria-labelledby="examples-title"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="ny-eyebrow">Примеры работ</p>
          <h2 id="examples-title" className="ny-heading">
            Так фигурки выглядят дома
          </h2>
        </div>
        <p className="max-w-md leading-relaxed text-taupe">
          Фотографии показывают живой оттенок, рельефную фактуру и масштаб
          украшений на еловых ветвях и в домашнем интерьере.
        </p>
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-12">
        {NEW_YEAR_EXAMPLES.map((example, index) => (
          <figure
            key={example.src}
            className={
              index === 0
                ? "group relative aspect-4/3 overflow-hidden rounded-3xl bg-sand md:col-span-7"
                : index === 1
                  ? "group relative aspect-4/3 overflow-hidden rounded-3xl bg-sand md:col-span-5"
                  : "group relative aspect-4/3 overflow-hidden rounded-3xl bg-sand md:col-span-4"
            }
          >
            <Image
              src={example.src}
              alt={example.alt}
              fill
              sizes={
                index === 0
                  ? "(max-width: 768px) 100vw, 58vw"
                  : index === 1
                    ? "(max-width: 768px) 100vw, 42vw"
                    : "(max-width: 768px) 100vw, 33vw"
              }
              className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
            />
          </figure>
        ))}
      </div>
    </section>
  );
}
