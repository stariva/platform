import {
  Building2Icon,
  CameraIcon,
  CoffeeIcon,
  HotelIcon,
  LayersIcon,
  MessageCircleIcon,
  PackageCheckIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ContactMasterButton } from "@/components/stariva/contact-master";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import { PhoneIcon } from "@/components/stariva/icons";
import { BreadcrumbJsonLd, FAQJsonLd } from "@/components/stariva/json-ld";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { getProductsResult } from "@/lib/catalog/service";
import { CONTACTS } from "@/lib/contacts";
import {
  groupNewYearProducts,
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  NEW_YEAR_BUSINESS_PATH,
  NEW_YEAR_MATERIAL_COPY,
  NEW_YEAR_PATH,
} from "@/lib/new-year";
import { SITE_OPEN_GRAPH, SITE_URL } from "@/lib/site-url";
import { minSetPriceLabel, ornamentPriceLabel } from "../_components/pricing";

export const revalidate = 300;

const BUSINESS_MESSAGE =
  "Здравствуйте, Ольга! Хочу украсить ёлку в кафе, отеле или другом пространстве фигурками Stariva. Напишу город, высоту ёлки и количество зон, пришлю фото помещения.";

const pageTitle = "Новогодние украшения для бизнеса — кафе, отели и салоны";
const pageDescription =
  "Небьющиеся ёлочные фигурки Stariva для ёлки в кофейне, отеле, ресторане, салоне или шоуруме. Подбор состава под интерьер, готовые наборы и фигурки поштучно от 7 штук, отправка по России.";

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  keywords: [
    "новогодние украшения для бизнеса",
    "украшение ёлки для кафе",
    "новогодний декор для отеля",
    "ёлочные украшения оптом",
    "небьющиеся ёлочные игрушки для ресторана",
    "новогоднее оформление кофейни",
    "корпоративные новогодние украшения",
    "Stariva для бизнеса",
  ],
  alternates: { canonical: `${SITE_URL}${NEW_YEAR_BUSINESS_PATH}` },
  openGraph: {
    ...SITE_OPEN_GRAPH,
    type: "website",
    title: "Новогодние украшения для кафе, отелей и салонов — Stariva",
    description: pageDescription,
    url: `${SITE_URL}${NEW_YEAR_BUSINESS_PATH}`,
    images: [
      {
        url: `${SITE_URL}/images/new-year/og-russkaya-skazka.jpg`,
        width: 1200,
        height: 630,
        alt: "Красно-молочные новогодние фигурки Stariva на еловых ветвях",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Новогодние украшения для бизнеса — Stariva",
    description: pageDescription,
    images: [`${SITE_URL}/images/new-year/og-russkaya-skazka.jpg`],
  },
};

const useCases = [
  {
    icon: CoffeeIcon,
    title: "Кофейни и пекарни",
    image: "/images/new-year/examples-cozy.webp",
    alt: "Красно-молочные фигурки Stariva на деревянном столе рядом с какао и еловыми ветвями",
    text: "Тёплая красно-молочная коллекция хорошо работает рядом с деревом, выпечкой, керамикой и мягким светом.",
    composition:
      "7–14 фигурок на компактную ёлку, входную группу или зону у стойки",
  },
  {
    icon: HotelIcon,
    title: "Отели и гостевые дома",
    image: "/images/new-year/examples-tree.webp",
    alt: "Новогодние фигурки с народным орнаментом на зелёной ёлке",
    text: "Единый набор образов помогает украсить ресепшн, лаунж или небольшую ёлку без услуг декоратора.",
    composition: "14–28 фигурок на основную ёлку или две небольшие точки",
  },
  {
    icon: StoreIcon,
    title: "Салоны и шоурумы",
    image: "/images/new-year/examples-closeup.webp",
    alt: "Фактурная новогодняя фигурка петуха крупным планом на фоне гирлянды",
    text: "Фигурки лёгкие и спокойно переносят случайное касание: их удобно размещать в зонах, где бывают гости.",
    composition: "7–14 фигурок на витрину, ресепшн или зону ожидания",
  },
  {
    icon: Building2Icon,
    title: "Рестораны и event‑площадки",
    image: "/images/new-year/examples-table.webp",
    alt: "Новогодние фигурки Stariva на столе и на ёлке в тёплом интерьере",
    text: "Узнаваемые народные образы становятся деталью, которую гости замечают, фотографируют и запоминают.",
    composition:
      "От 14 фигурок на фотозону, главную ёлку или несколько столовых зон",
  },
];

const advantages = [
  {
    icon: ShieldCheckIcon,
    title: "Безопаснее в потоке гостей",
    text: "Фигурки не разбиваются на острые осколки, как стекло. Это особенно важно рядом с детьми, очередью, гардеробом и проходами.",
  },
  {
    icon: CameraIcon,
    title: "Хорошо выглядят в кадре",
    text: "Матовый рельеф и контрастный народный узор читаются и вживую, и на фотографиях гостей — без лишней визуальной суеты.",
  },
  {
    icon: LayersIcon,
    title: "Сразу цельная стилистика",
    text: "Коллекция уже собрана по цвету, форме и смыслу, поэтому ёлка выглядит профессионально даже без декоратора.",
  },
  {
    icon: PackageCheckIcon,
    title: "Удобно хранить после сезона",
    text: "Футляры с отдельными ячейками на 7 или 14 фигурок помогают бережно упаковать коллекцию до следующего года.",
  },
];

const collections = [
  {
    name: "Русская сказка",
    palette: "Красный + молочный",
    image: "/images/new-year/collection-russkaya-skazka.webp",
    alt: "Красно-молочные новогодние фигурки коллекции «Русская сказка»",
    text: "Тёплая, узнаваемая и очень праздничная палитра. Подходит кофейням, пекарням, ресторанам русской кухни, гостевым домам и интерьерам с деревом.",
    fit: "Если нужен уют, гостеприимство и ощущение народной сказки",
  },
  {
    name: "Зимний лес",
    palette: "Синий + белый",
    image: "/images/new-year/winter-forest-set.png",
    alt: "Сине-белые новогодние фигурки коллекции «Зимний лес»",
    text: "Более спокойная и графичная линия с Дедом Морозом, оленем, ёлкой и лесными зверями. Хорошо работает в современных, скандинавских и светлых интерьерах.",
    fit: "Если нужен сдержанный зимний образ без красной классики",
  },
];

const scenarios = [
  {
    count: `от ${MIN_NEW_YEAR_ORNAMENT_QUANTITY} фигурок`,
    title: "Одна небольшая точка",
    text: "Компактная ёлка, витрина, стойка или зона ожидания. Можно начать с готового набора или собрать свой состав поштучно.",
  },
  {
    count: "14–28 фигурок",
    title: "Основная ёлка или две зоны",
    text: "Более плотное украшение главной ёлки, ресепшна и фотозоны. Удобно сочетать два готовых набора или добавить повторяющиеся образы.",
  },
  {
    count: "от 28 фигурок",
    title: "Несколько пространств",
    text: "Несколько ёлок, залов, точек одной сети или единый сезонный проект. Такой объём лучше согласовать с Ольгой по составу и дате готовности.",
  },
];

const processSteps = [
  {
    step: "01",
    title: "Пришлите фото и вводные",
    text: "Достаточно фото помещения, города, высоты ёлки и пожеланий: красно-молочная или сине-белая гамма, одна точка или несколько.",
  },
  {
    step: "02",
    title: "Получите спокойную рекомендацию",
    text: "Ольга подскажет, какой состав будет выглядеть целостно: готовый набор, повторяющиеся фигурки или смешанный комплект.",
  },
  {
    step: "03",
    title: "Согласуете цену и дату",
    text: "Точную стоимость и срок подтверждаем до оплаты. Небольшие партии обычно изготавливаются за 1–2 дня, большие — по согласованному графику.",
  },
  {
    step: "04",
    title: "Получаете и украшаете",
    text: "Заказ можно оформить онлайн с доставкой Ozon. Подвесы уже есть у фигурок, монтаж и специальный крепёж не нужны.",
  },
];

const faqItems = [
  {
    question: "Какой минимальный заказ для бизнеса?",
    answer: `Один готовый набор или от ${MIN_NEW_YEAR_ORNAMENT_QUANTITY} отдельных фигурок — они печатаются производственной партией. Для нескольких точек можно согласовать больший состав.`,
  },
  {
    question: "Подходят ли фигурки для мест, где много гостей и детей?",
    answer:
      "Да, это одно из главных преимуществ коллекции: при случайном падении фигурки не разбиваются на острые осколки, как стекло. При этом это декор, а не сертифицированная детская игрушка, поэтому постоянную игру ими мы не предполагаем.",
  },
  {
    question: "Можно ли сделать украшения в цветах бренда или с логотипом?",
    answer:
      "Сейчас коллекция производится в двух фирменных палитрах: красно-молочной и сине-белой. Логотипы и индивидуальные цвета в этом сезоне не наносим — зато такой формат позволяет быстро изготавливать повторные партии.",
  },
  {
    question: "Сколько времени занимает изготовление?",
    answer:
      "Небольшие партии обычно изготавливаются за 1–2 дня, затем добавляется срок доставки. Для большого количества фигурок или нескольких точек дату готовности подтверждаем до оплаты.",
  },
  {
    question: "Можно ли оформить заказ на юридическое лицо?",
    answer:
      "Ольга работает как самозанятая: выдаёт чек НПД, а по запросу подготовит договор и акт. Напишите заранее, какие документы нужны вашей бухгалтерии.",
  },
  {
    question: "Что делать, если не знаем, сколько фигурок нужно?",
    answer:
      "Пришлите фото ёлки или зоны, примерную высоту ёлки и желаемое настроение. Ольга подскажет спокойный состав без лишнего количества.",
  },
];

function ArrowIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 7h8M8 4l3 3-3 3"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default async function NewYearBusinessPage() {
  const result = await getProductsResult();
  const groups = groupNewYearProducts(result.products);
  const setPrice = minSetPriceLabel(groups);
  const ornamentPrice = ornamentPriceLabel(groups);

  return (
    <div className="bg-parchment text-espresso pt-[60px] lg:pt-[68px]">
      <Header variant="solid" selectedSectionHref={NEW_YEAR_BUSINESS_PATH} />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Новогодние украшения", href: NEW_YEAR_PATH },
          { name: "Для бизнеса", href: NEW_YEAR_BUSINESS_PATH },
        ]}
      />
      <FAQJsonLd items={faqItems} />

      <main id="main-content" tabIndex={-1}>
        <section className="relative overflow-hidden bg-[#7f2d26] text-white">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_18%,rgba(255,241,220,0.20),transparent_34%),linear-gradient(90deg,rgba(88,25,22,0.96),rgba(127,45,38,0.82)_48%,rgba(52,18,17,0.72))]" />

          <div className="relative mx-auto grid max-w-[1440px] gap-10 px-6 pb-16 pt-12 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:px-14 lg:pb-24 lg:pt-20">
            <div className="max-w-2xl">
              <nav
                aria-label="Хлебные крошки"
                className="mb-7 flex flex-wrap items-center gap-2 text-xs text-white/62"
              >
                <Link
                  href={NEW_YEAR_PATH}
                  className="underline-offset-4 hover:underline"
                >
                  Новогодние украшения
                </Link>
                <span aria-hidden="true">/</span>
                <span>Для бизнеса</span>
              </nav>
              <p className="label-caps tracking-widest text-white/62">
                Stariva Business · сезон 2027
              </p>
              <h1 className="mt-5 font-serif text-[clamp(3rem,6vw,6.2rem)] leading-[0.94] tracking-tight text-balance">
                Новогодняя ёлка, которую гости запомнят
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-[1.75] text-white/76 lg:text-xl">
                Небьющиеся фигурки с народными орнаментами для кофейни, отеля,
                ресторана, салона или шоурума. Поможем выбрать цельный состав
                под интерьер — от одной компактной ёлки до нескольких зон.
              </p>

              {(setPrice || ornamentPrice) && (
                <p className="mt-6 font-serif text-2xl text-white">
                  {setPrice && <>Наборы {setPrice}</>}
                  {setPrice && ornamentPrice && (
                    <span className="text-white/52"> · </span>
                  )}
                  {ornamentPrice && (
                    <span className="text-lg text-white/72">
                      фигурки {ornamentPrice}
                    </span>
                  )}
                </p>
              )}

              <div className="mt-9 flex flex-wrap gap-4">
                <ContactMasterButton
                  source="new_year_business_hero"
                  message={BUSINESS_MESSAGE}
                  className="inline-flex min-h-12 items-center gap-3 rounded-full bg-white px-7 py-4 label-caps-md text-[#7f2d26] transition-colors hover:bg-[#f5eee3]"
                >
                  <MessageCircleIcon className="h-4 w-4" strokeWidth={1.4} />
                  Получить подборку
                </ContactMasterButton>
                <TrackedLink
                  href={`${NEW_YEAR_PATH}#configurator`}
                  goal="newyear_business_to_configurator"
                  beforeLeave
                  className="inline-flex min-h-12 items-center gap-3 rounded-full border border-white/28 px-7 py-4 label-caps-md text-white transition-colors hover:border-white/62"
                >
                  Собрать набор онлайн
                  <ArrowIcon />
                </TrackedLink>
              </div>

              <div className="mt-10 grid max-w-2xl grid-cols-2 overflow-hidden rounded-2xl border border-white/12 sm:grid-cols-4">
                {[
                  ["8–10 см", "высота фигурок"],
                  ["0", "острых осколков"],
                  [`${MIN_NEW_YEAR_ORNAMENT_QUANTITY}+`, "фигурок в партии"],
                  ["1–2 дня", "малая партия"],
                ].map(([value, label]) => (
                  <div
                    key={label}
                    className="border-white/10 px-4 py-4 odd:border-r sm:[&:not(:last-child)]:border-r"
                  >
                    <p className="font-serif text-2xl leading-none text-white">
                      {value}
                    </p>
                    <p className="mt-2 text-[11px] uppercase tracking-[0.12em] text-white/58">
                      {label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative">
              <div className="relative overflow-hidden rounded-[2rem] border border-white/16 bg-white/8 shadow-[0_32px_90px_rgba(33,8,7,0.34)]">
                <Image
                  src="/images/new-year/hero-russkaya-skazka-v2.webp"
                  alt="Красно-молочные новогодние фигурки Stariva на зелёной ёлке в тёплом интерьере"
                  width={1536}
                  height={1024}
                  priority
                  className="aspect-[4/3] w-full object-cover"
                  sizes="(max-width: 1024px) 100vw, 52vw"
                />
              </div>
              <div className="absolute -bottom-6 left-5 right-5 rounded-2xl border border-white/14 bg-[#351615]/92 p-5 shadow-2xl backdrop-blur md:left-10 md:right-auto md:max-w-sm">
                <p className="label-caps text-white/50">Почему это работает</p>
                <p className="mt-2 text-sm leading-relaxed text-white/78">
                  {NEW_YEAR_MATERIAL_COPY}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-[1320px] px-6 lg:px-10">
            <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
              <div>
                <p className="label-caps tracking-widest text-terracotta">
                  Для коммерческих пространств
                </p>
                <h2 className="mt-4 font-serif text-[clamp(2.4rem,4.5vw,4.5rem)] leading-[1.04] tracking-tight">
                  Декор, который не боится людского потока
                </h2>
              </div>
              <p className="max-w-2xl text-base leading-[1.85] text-taupe lg:justify-self-end">
                В кафе и отеле ёлку трогают, фотографируют, задевают сумками и
                детьми. Поэтому здесь важны не только красота и стиль, но и
                спокойствие команды: украшение не должно превратиться в осколки
                на полу или в испорченное впечатление гостя.
              </p>
            </div>

            <div className="mt-12 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {advantages.map((item) => (
                <article
                  key={item.title}
                  className="rounded-3xl border border-espresso/10 bg-white p-6 transition-shadow duration-300 hover:shadow-[0_14px_48px_rgba(22,21,19,0.08)]"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#a52127]/10 text-[#a52127]">
                    <item.icon className="h-5 w-5" strokeWidth={1.5} />
                  </span>
                  <h3 className="mt-5 font-serif text-2xl leading-tight">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-sm leading-[1.75] text-taupe">
                    {item.text}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-sand py-20 lg:py-28">
          <div className="mx-auto max-w-[1320px] px-6 lg:px-10">
            <div className="mb-12 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="label-caps tracking-widest text-terracotta">
                  Где использовать
                </p>
                <h2 className="mt-4 font-serif text-[clamp(2.4rem,4.5vw,4.5rem)] leading-[1.04] tracking-tight">
                  Подберём сценарий под ваш формат
                </h2>
              </div>
              <p className="max-w-xl text-sm leading-[1.8] text-taupe">
                Количество ниже — не жёсткое правило, а рабочий ориентир для
                первого разговора. Точный состав зависит от высоты ёлки,
                плотности ветвей, освещения и того, должна ли она быть фоном или
                главной фотозоной.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              {useCases.map((item) => (
                <article
                  key={item.title}
                  className="group overflow-hidden rounded-[1.75rem] border border-espresso/10 bg-parchment"
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-espresso/5">
                    <Image
                      src={item.image}
                      alt={item.alt}
                      fill
                      sizes="(max-width: 768px) 100vw, 50vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-espresso/48 via-transparent to-transparent" />
                    <div className="absolute bottom-5 left-5 flex items-center gap-3 text-white">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/14 backdrop-blur">
                        <item.icon className="h-5 w-5" strokeWidth={1.5} />
                      </span>
                      <h3 className="font-serif text-2xl">{item.title}</h3>
                    </div>
                  </div>
                  <div className="p-6 lg:p-7">
                    <p className="text-sm leading-[1.8] text-taupe">
                      {item.text}
                    </p>
                    <div className="mt-5 rounded-2xl bg-white px-5 py-4">
                      <p className="label-caps text-[11px] text-taupe">
                        Ориентир для брифа
                      </p>
                      <p className="mt-2 text-sm font-medium leading-relaxed text-espresso">
                        {item.composition}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-[1320px] px-6 lg:px-10">
            <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr]">
              <div>
                <p className="label-caps tracking-widest text-terracotta">
                  Две готовые стилистики
                </p>
                <h2 className="mt-4 font-serif text-[clamp(2.4rem,4.5vw,4.5rem)] leading-[1.04] tracking-tight">
                  Выберите настроение пространства
                </h2>
                <p className="mt-6 max-w-md text-sm leading-[1.85] text-taupe">
                  Ограниченная палитра — осознанное преимущество: коллекция
                  выглядит целостно, повторные партии не отличаются, а команда
                  не собирает случайные игрушки из разных магазинов.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {collections.map((collection) => (
                  <article
                    key={collection.name}
                    className="flex flex-col overflow-hidden rounded-[1.75rem] border border-espresso/10 bg-white"
                  >
                    <div className="relative aspect-[4/3] bg-[#f5eee3]">
                      <Image
                        src={collection.image}
                        alt={collection.alt}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-contain p-6"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <p className="label-caps text-[11px] text-terracotta">
                        {collection.palette}
                      </p>
                      <h3 className="mt-3 font-serif text-3xl">
                        {collection.name}
                      </h3>
                      <p className="mt-4 text-sm leading-[1.8] text-taupe">
                        {collection.text}
                      </p>
                      <p className="mt-auto pt-5 text-sm font-medium text-espresso">
                        {collection.fit}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="bg-[#7f2d26] py-20 text-white lg:py-28">
          <div className="mx-auto max-w-[1320px] px-6 lg:px-10">
            <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-end">
              <div>
                <p className="label-caps tracking-widest text-white/52">
                  Сколько нужно
                </p>
                <h2 className="mt-4 font-serif text-[clamp(2.4rem,4.5vw,4.5rem)] leading-[1.04] tracking-tight">
                  Три понятных масштаба заказа
                </h2>
              </div>
              <p className="max-w-2xl text-sm leading-[1.85] text-white/68">
                Лучше начать с роли ёлки: она может быть тихим сезонным
                акцентом, украшением ресепшна или полноценной фотозоной. От
                этого зависит плотность декора и количество повторяющихся
                фигурок.
              </p>
            </div>

            <div className="mt-12 grid gap-px overflow-hidden rounded-[1.75rem] border border-white/12 bg-white/10 lg:grid-cols-3">
              {scenarios.map((scenario) => (
                <article
                  key={scenario.title}
                  className="bg-[#84332c] p-7 lg:p-9"
                >
                  <p className="font-serif text-3xl text-white">
                    {scenario.count}
                  </p>
                  <h3 className="mt-5 font-serif text-2xl leading-tight text-white">
                    {scenario.title}
                  </h3>
                  <p className="mt-4 text-sm leading-[1.8] text-white/68">
                    {scenario.text}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-[1.75rem] border border-white/12 bg-white/8 p-6 lg:flex-row lg:items-center lg:p-8">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-[#7f2d26]">
                  <SparklesIcon className="h-5 w-5" strokeWidth={1.5} />
                </span>
                <div>
                  <h3 className="font-serif text-2xl">
                    Не хотите считать сами?
                  </h3>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/68">
                    Пришлите фото ёлки или зоны — Ольга предложит спокойный
                    состав без лишних фигурок и скажет, что заказать не стоит.
                  </p>
                </div>
              </div>
              <ContactMasterButton
                source="new_year_business_scale"
                message={BUSINESS_MESSAGE}
                className="inline-flex min-h-12 shrink-0 items-center rounded-full bg-white px-7 py-4 label-caps-md text-[#7f2d26] transition-colors hover:bg-[#f5eee3]"
              >
                Обсудить мой объект
              </ContactMasterButton>
            </div>
          </div>
        </section>

        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-[1320px] px-6 lg:px-10">
            <div className="mb-12 max-w-3xl">
              <p className="label-caps tracking-widest text-terracotta">
                Как проходит заказ
              </p>
              <h2 className="mt-4 font-serif text-[clamp(2.4rem,4.5vw,4.5rem)] leading-[1.04] tracking-tight">
                Без выезда, сложного брифа и декоратора
              </h2>
            </div>

            <ol className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              {processSteps.map((step) => (
                <li
                  key={step.step}
                  className="rounded-[1.75rem] border border-espresso/10 bg-white p-6"
                >
                  <p className="font-serif text-5xl leading-none text-espresso/12">
                    {step.step}
                  </p>
                  <h3 className="mt-6 font-serif text-2xl leading-tight">
                    {step.title}
                  </h3>
                  <p className="mt-4 text-sm leading-[1.8] text-taupe">
                    {step.text}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-sand py-20 lg:py-28">
          <div className="mx-auto grid max-w-[1320px] gap-10 px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-10">
            <div className="relative overflow-hidden rounded-[2rem] bg-white">
              <Image
                src="/images/new-year/gift-box-open.webp"
                alt="Красный подарочный футляр-шкатулка с ячейками для новогодних фигурок"
                width={648}
                height={648}
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="aspect-square w-full object-cover"
              />
            </div>
            <div>
              <p className="label-caps tracking-widest text-terracotta">
                Упаковка и хранение
              </p>
              <h2 className="mt-4 font-serif text-[clamp(2.4rem,4.5vw,4.5rem)] leading-[1.04] tracking-tight">
                Футляры, которые пригодятся после праздников
              </h2>
              <p className="mt-6 max-w-xl text-base leading-[1.85] text-taupe">
                Для наборов есть выдвижные футляры-шкатулки на 7 или 14 фигурок:
                с ними декор удобно принять, распределить по зонам, а после
                сезона аккуратно упаковать до следующего года. Если украшения
                остаются в подарок гостям или команде, футляр сразу делает набор
                презентабельным без дополнительной упаковки.
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-white p-5">
                  <p className="font-serif text-3xl">7</p>
                  <p className="mt-1 text-sm text-taupe">
                    ячеек в стандартном футляре
                  </p>
                </div>
                <div className="rounded-2xl bg-white p-5">
                  <p className="font-serif text-3xl">14</p>
                  <p className="mt-1 text-sm text-taupe">
                    ячеек в большом футляре
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="py-20 lg:py-28">
          <div className="mx-auto max-w-4xl px-6">
            <div className="mb-10 text-center">
              <p className="label-caps tracking-widest text-terracotta">FAQ</p>
              <h2 className="mt-4 font-serif text-[clamp(2.2rem,4vw,3.8rem)] leading-[1.06] tracking-tight">
                Вопросы перед сезонным заказом
              </h2>
            </div>
            <div className="space-y-3">
              {faqItems.map((item) => (
                <details
                  key={item.question}
                  className="group overflow-hidden rounded-2xl border border-espresso/10 bg-white"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-left font-serif text-lg text-espresso transition-colors hover:bg-parchment">
                    {item.question}
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className="shrink-0 text-espresso/55 transition-transform duration-200 group-open:rotate-180"
                    >
                      <path
                        d="M3 6l5 5 5-5"
                        stroke="currentColor"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </summary>
                  <p className="border-t border-espresso/8 px-6 pb-6 pt-4 text-sm leading-[1.85] text-taupe">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-espresso py-20 text-parchment lg:py-28">
          <div className="mx-auto grid max-w-[1320px] gap-10 px-6 lg:grid-cols-[1fr_0.85fr] lg:items-center lg:px-10">
            <div>
              <p className="label-caps tracking-widest text-parchment/48">
                Следующий шаг
              </p>
              <h2 className="mt-4 font-serif text-[clamp(2.5rem,5vw,5rem)] leading-[1.02] tracking-tight text-balance">
                Пришлите фото ёлки или зоны — предложим состав
              </h2>
              <p className="mt-6 max-w-xl text-base leading-[1.85] text-parchment/68">
                Напишите город, высоту ёлки, количество зон и желаемую дату
                получения. Если проще выбрать самостоятельно, готовые наборы и
                отдельные фигурки уже доступны в конфигураторе.
              </p>
              <div className="mt-8 flex flex-wrap gap-4">
                <TrackedLink
                  href={`${NEW_YEAR_PATH}#configurator`}
                  goal="newyear_business_footer_to_configurator"
                  beforeLeave
                  className="inline-flex min-h-12 items-center gap-3 rounded-full border border-parchment/22 px-7 py-4 label-caps-md text-parchment transition-colors hover:border-parchment/60"
                >
                  Смотреть коллекцию
                  <ArrowIcon />
                </TrackedLink>
                <Link
                  href="/b2b"
                  className="inline-flex min-h-12 items-center gap-3 rounded-full border border-parchment/22 px-7 py-4 label-caps-md text-parchment transition-colors hover:border-parchment/60"
                >
                  Макраме для интерьера
                  <ArrowIcon />
                </Link>
              </div>
            </div>

            <div className="rounded-[2rem] border border-parchment/12 bg-parchment/6 p-7 lg:p-9">
              <p className="text-sm leading-[1.8] text-parchment/66">
                Удобнее всего написать в мессенджер: туда можно сразу отправить
                фото помещения, ссылку на интерьер или референс настроения.
              </p>
              <ContactMasterButton
                source="new_year_business_footer"
                message={BUSINESS_MESSAGE}
                className="mt-6 flex w-full items-center justify-center gap-3 rounded-full bg-parchment px-7 py-5 label-caps-md text-espresso transition-colors hover:bg-linen"
              >
                <MessageCircleIcon className="h-5 w-5" strokeWidth={1.4} />
                Написать Ольге
              </ContactMasterButton>
              <a
                href={CONTACTS.phoneHref}
                className="mt-4 flex w-full items-center justify-center gap-3 rounded-full border border-parchment/18 px-7 py-5 text-parchment transition-colors hover:border-parchment/50"
              >
                <PhoneIcon className="h-5 w-5 shrink-0" />
                <span className="font-serif text-xl">{CONTACTS.phone}</span>
              </a>
              <p className="mt-6 border-t border-parchment/10 pt-5 text-[11px] uppercase tracking-[0.12em] text-parchment/48">
                Чек НПД · по запросу договор и акт · доставка по России
              </p>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
