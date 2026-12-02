import { NEW_YEAR_VIDEOS } from "./data";
import { NewYearVideo } from "./new-year-video";

export function VideoSection() {
  return (
    <section id="video" className="ny-section" aria-labelledby="video-title">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="ny-eyebrow">Видео</p>
          <h2 id="video-title" className="ny-heading">
            Коллекция в движении
          </h2>
        </div>
        <p className="max-w-md leading-relaxed text-taupe">
          Короткие ролики показывают объём фигурок, глубину красного цвета и то,
          как украшения выглядят в руках и на ёлке.
        </p>
      </div>
      <div className="mt-10 grid gap-4 lg:grid-cols-12">
        <figure className="overflow-hidden rounded-3xl bg-sand lg:col-span-7">
          <span className="relative block aspect-3/2 overflow-hidden bg-espresso/5">
            <NewYearVideo
              src={NEW_YEAR_VIDEOS.wide.src}
              poster={NEW_YEAR_VIDEOS.wide.poster}
              label={NEW_YEAR_VIDEOS.wide.label}
              className="absolute inset-0"
            />
          </span>
          <figcaption className="p-5">
            <h3 className="font-serif text-2xl text-espresso">
              {NEW_YEAR_VIDEOS.wide.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-taupe">
              {NEW_YEAR_VIDEOS.wide.text}
            </p>
          </figcaption>
        </figure>
        <div className="grid grid-cols-2 gap-4 self-start lg:col-span-5">
          {NEW_YEAR_VIDEOS.vertical.map((video) => (
            <figure
              key={video.src}
              className="overflow-hidden rounded-3xl bg-sand"
            >
              <span className="relative block aspect-9/16 overflow-hidden bg-espresso/5">
                <NewYearVideo
                  src={video.src}
                  poster={video.poster}
                  label={video.label}
                  className="absolute inset-0"
                />
              </span>
              <figcaption className="p-3 sm:p-4">
                <h3 className="font-serif text-base text-espresso sm:text-xl">
                  {video.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-taupe sm:text-sm">
                  {video.text}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
