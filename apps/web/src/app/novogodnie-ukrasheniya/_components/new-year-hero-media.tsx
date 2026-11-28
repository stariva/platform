import Image from "next/image";
import { cn } from "@/lib/utils";
import newYearHero from "../../../../public/images/new-year/hero-russkaya-skazka-v2.webp";
import { NewYearVideo } from "./new-year-video";

function Caption({ children }: { children: React.ReactNode }) {
  return (
    <span className="absolute bottom-2.5 left-2.5 z-10 max-w-[calc(100%-4.5rem)] rounded-full bg-white/85 px-3 py-1 text-[11px] font-medium leading-snug text-espresso shadow-sm backdrop-blur-sm lg:text-xs">
      {children}
    </span>
  );
}

const tile = cn(
  "relative h-[68vw] max-h-88 shrink-0 snap-start overflow-hidden rounded-xl bg-espresso/5",
  "lg:h-auto lg:max-h-none lg:w-auto lg:rounded-2xl",
);

/**
 * Медиа-коллаж первого экрана: на одном экране сразу отвечает на главные
 * вопросы покупателя — как коллекция смотрится на ёлке, как фигурки играют
 * вживую в руках, какой у них рельеф вблизи и в какой шкатулке они приедут.
 * На телефоне — горизонтальная лента со свайпом и «подглядывающим» следующим
 * сюжетом, на десктопе — журнальная bento-сетка.
 */
export function NewYearHeroMedia() {
  return (
    <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto p-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:aspect-4/3 lg:grid-cols-[5fr_3fr] lg:grid-rows-[5fr_3fr] lg:gap-2.5 lg:overflow-visible lg:p-2.5">
      <div className={cn(tile, "aspect-4/3 w-[76vw] lg:aspect-auto")}>
        <Image
          src={newYearHero}
          alt="Шар, резной наличник, балалайка, петух и баранка с красно-молочными узорами на еловых ветвях в тёплом свете гирлянды"
          fill
          placeholder="blur"
          fetchPriority="high"
          sizes="(max-width: 1023px) 76vw, 560px"
          className="object-cover"
        />
        <Caption>Вся коллекция — на одной ёлке</Caption>
      </div>
      <div className={cn(tile, "w-[46vw]")}>
        <NewYearVideo
          variant="hero"
          src="/videos/new-year/kozlik-in-hands.mp4"
          poster="/videos/new-year/kozlik-in-hands-poster.webp"
          label="Красный козлик с молочным цветочным орнаментом в руках на фоне подарочной коробки"
          className="absolute inset-0"
        />
        <Caption>Видео: масштаб в руках</Caption>
      </div>
      <div className={cn(tile, "w-[64vw]")}>
        <Image
          src="/images/new-year/examples-closeup.webp"
          alt="Петух и резной наличник крупным планом на деревянной поверхности — виден двухцветный рельеф слоёв"
          fill
          sizes="(max-width: 1023px) 64vw, 530px"
          className="object-cover object-[50%_28%]"
        />
        <Caption>Вплавленный рельеф</Caption>
      </div>
      <div className={cn(tile, "w-[50vw]")}>
        <Image
          src="/images/new-year/gift-box-inside.webp"
          alt="Открытая красная подарочная коробка с новогодними украшениями внутри индивидуальных ячеек"
          fill
          sizes="(max-width: 1023px) 50vw, 320px"
          className="object-cover"
        />
        <Caption>Футляр-шкатулка</Caption>
      </div>
    </div>
  );
}
