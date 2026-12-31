import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommunityNote } from "@/components/stariva/community-invite";
import { Footer } from "@/components/stariva/footer";
import { Header } from "@/components/stariva/header";
import {
  BreadcrumbJsonLd,
  CourseJsonLd,
  FAQJsonLd,
} from "@/components/stariva/json-ld";
import { ReviewCard } from "@/components/stariva/review-card";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { getWorkshopReviews } from "@/lib/catalog/service";
import { SITE_URL as BASE_URL, SITE_OPEN_GRAPH } from "@/lib/site-url";
import { preorderBonusFor } from "@/lib/workshops/preorder-bonus";
import {
  fetchPublishedWorkshops,
  getWorkshopBySlug,
} from "@/lib/workshops/workshops-db";
import {
  absoluteImageUrl,
  categoryLabels,
  formatDurationLabel,
  formatLessonsCount,
  formatPrice,
  formatReleaseDate,
  formatReleaseDateTime,
  isPreorder,
  levelColors,
  levelLabels,
} from "@/lib/workshops-data";
import { WorkshopPurchase } from "./workshop-purchase";

// Страницы курсов собираются по запросу и кэшируются; админка сбрасывает кэш
// при сохранении. Старт уроков меняет цену и кнопку без сохранения в админке,
// поэтому кэш короткий: дольше пяти минут старая цена на странице не висит.
export const revalidate = 300;

/** «1 отзыв», «3 отзыва», «12 отзывов» */
function pluralReviews(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "отзыв";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "отзыва";
  return "отзывов";
}

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const workshop = await getWorkshopBySlug(slug);
  if (!workshop) return {};

  const title = `${workshop.title} — мастер-класс по макраме`;
  const preorder = isPreorder(workshop) && workshop.releaseAt;
  const callToAction = preorder
    ? `Предзаказ на сайте Stariva: уроки откроются ${formatReleaseDate(preorder)}.`
    : workshop.price === 0
      ? "Бесплатно на сайте Stariva."
      : workshop.ozonUrl
        ? "Купить на Ozon."
        : "Купить на сайте Stariva.";
  const lessonsInfo =
    workshop.lessonsCount > 0
      ? ` ${formatLessonsCount(workshop.lessonsCount)}, ${workshop.duration}.`
      : "";
  const description = `${workshop.description} Уровень: ${levelLabels[workshop.level]}.${lessonsInfo} ${callToAction}`;
  const url = `/workshops/${slug}`;
  const image = absoluteImageUrl(BASE_URL, workshop.cover);

  return {
    title,
    description,
    alternates: {
      canonical: `${BASE_URL}${url}`,
      types: {
        "text/markdown": [
          {
            url: `${BASE_URL}${url}/index.md`,
            title: `${workshop.title} — Markdown-версия`,
          },
        ],
      },
    },
    openGraph: {
      ...SITE_OPEN_GRAPH,
      type: "website",
      title,
      description,
      url: `${BASE_URL}${url}`,
      images: [{ url: image, width: 1200, height: 675, alt: workshop.title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

// На телефоне обложка идёт в своих пропорциях (не выше 4:5) — узкая полоска в рамке
// 16:9 там слишком мелкая. С sm вертикальное фото встаёт по центру рамки 16:9,
// а поля по бокам заполняет его же размытая копия. Фото 16:9 занимает рамку как есть.
function CoverPhoto({
  src,
  alt,
  sizes,
  priority,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
}) {
  return (
    <>
      <Image
        src={src}
        alt=""
        aria-hidden="true"
        fill
        sizes="96px"
        className="hidden sm:block object-cover scale-110 blur-2xl opacity-80"
      />
      <Image
        src={src}
        alt={alt}
        width={1200}
        height={675}
        sizes={sizes}
        className="w-full h-auto max-h-[125vw] object-cover object-top sm:absolute sm:inset-0 sm:h-full sm:max-h-none sm:object-contain"
        priority={priority}
      />
    </>
  );
}

export default async function WorkshopDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const workshop = await getWorkshopBySlug(slug);
  if (!workshop) notFound();

  const [published, reviews] = await Promise.all([
    fetchPublishedWorkshops(),
    getWorkshopReviews(workshop.slug),
  ]);
  const related = published
    .filter((w) => w.slug !== workshop.slug && w.category === workshop.category)
    .slice(0, 3);

  const url = `/workshops/${slug}`;
  // Предзаказ: уроков ещё нет, они откроются в дату старта
  const preorder = isPreorder(workshop) && workshop.releaseAt;
  const releaseLabel = preorder ? formatReleaseDateTime(preorder) : null;
  const bonus = preorder ? preorderBonusFor(workshop.slug) : undefined;

  const faqItems = [
    {
      question: "Как долго у меня будет доступ к курсу?",
      answer:
        "Доступ к курсу предоставляется навсегда. После покупки вы можете смотреть уроки в любое время с любого устройства.",
    },
    {
      question: "Нужен ли опыт для прохождения курса?",
      answer: `Курс рассчитан на уровень «${levelLabels[workshop.level]}». ${workshop.level === "beginner" ? "Никакого предварительного опыта не требуется — всё объясняется с нуля." : workshop.level === "intermediate" ? "Желательно знание базовых узлов макраме." : "Требуется уверенное владение базовыми техниками макраме."}`,
    },
    {
      question: "Какие материалы нужны для курса?",
      answer: `Для курса понадобятся: ${workshop.materials.join(", ")}. Полный список с рекомендациями по покупке есть в первом уроке.`,
    },
    ...(releaseLabel
      ? [
          {
            question: "Когда откроются уроки?",
            answer: `Сейчас идёт предзаказ: уроки откроются в личном кабинете ${releaseLabel}. Мы напомним о старте письмом за неделю, за день и в сам день.`,
          },
          {
            question: "Как оформить предзаказ?",
            answer:
              "Прямо на сайте, без регистрации: укажите email и оплатите онлайн через ЮKassa — картой или по СБП. Сразу после оплаты придёт письмо со ссылкой на личный кабинет.",
          },
        ]
      : [
          {
            question:
              workshop.price === 0
                ? "Это точно бесплатно?"
                : "Где купить курс?",
            answer:
              workshop.price === 0
                ? "Да, этот мастер-класс бесплатный. Войдите или зарегистрируйтесь на сайте — доступ к видео появится сразу, без оплаты."
                : "Курс можно купить прямо на сайте: нажмите «Купить», оплатите онлайн через YooKassa, и доступ к видеоурокам сразу появится в вашем личном кабинете.",
          },
        ]),
  ];

  return (
    <div className="min-h-screen bg-parchment text-espresso">
      <Header variant="solid" />
      <BreadcrumbJsonLd
        items={[
          { name: "Главная", href: "/" },
          { name: "Мастер-классы", href: "/workshops" },
          { name: workshop.title, href: url },
        ]}
      />
      <CourseJsonLd
        name={workshop.title}
        description={workshop.description}
        image={workshop.cover}
        price={workshop.price}
        url={url}
        duration={workshop.duration}
        level={workshop.level}
        lessonsCount={workshop.lessonsCount}
        ozonUrl={workshop.ozonUrl}
        preorder={Boolean(preorder)}
      />
      <FAQJsonLd items={faqItems} />

      {/* Breadcrumb */}
      <div className="max-w-6xl mx-auto px-6 md:px-10 pt-8 pb-2">
        <Breadcrumb>
          <BreadcrumbList className="text-xs text-taupe">
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link
                  href="/"
                  className="hover:text-espresso transition-colors"
                >
                  Главная
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator>/</BreadcrumbSeparator>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link
                  href="/workshops"
                  className="hover:text-espresso transition-colors"
                >
                  Мастер-классы
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator>/</BreadcrumbSeparator>
            <BreadcrumbItem>
              <BreadcrumbPage className="text-espresso">
                {workshop.title}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <main
        id="main-content"
        tabIndex={-1}
        className="max-w-6xl mx-auto px-6 md:px-10 py-8 md:py-12"
      >
        {/* На мобильном карточка покупки идёт сразу после обложки, на десктопе — липкая колонка справа */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-x-16 gap-y-10 lg:gap-y-0">
          {/* Left: title + cover */}
          <div className="lg:col-start-1 lg:row-start-1 lg:mb-10">
            {/* Title block */}
            <div className="mb-6 md:mb-8">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-4">
                <Link
                  href={`/workshops?category=${workshop.category}`}
                  className="label-caps text-xs text-taupe hover:text-terracotta transition-colors"
                >
                  {categoryLabels[workshop.category]}
                </Link>
                <span className="text-espresso/20">·</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border-0 whitespace-nowrap ${levelColors[workshop.level]}`}
                >
                  {levelLabels[workshop.level]}
                </span>
                {preorder ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-terracotta text-parchment whitespace-nowrap">
                    Предзаказ · старт {formatReleaseDate(preorder)}
                  </span>
                ) : null}
              </div>
              <h1 className="font-serif text-4xl md:text-5xl text-espresso mb-3 text-balance">
                {workshop.title}
              </h1>
              <p className="text-taupe text-lg leading-relaxed">
                {workshop.subtitle}
              </p>
            </div>

            {/* Cover */}
            <div className="relative sm:aspect-video rounded-2xl overflow-hidden bg-sand">
              <CoverPhoto
                src={workshop.cover}
                alt={workshop.title}
                sizes="(max-width: 1024px) 100vw, 700px"
                priority
              />
              {workshop.price > 0 ? null : (
                <div className="absolute top-4 left-4">
                  <span className="px-3 py-1 rounded-full bg-terracotta text-parchment text-xs label-caps">
                    Бесплатно
                  </span>
                </div>
              )}
            </div>
            {/* Платные курсы: плашка под обложкой */}
            {workshop.price > 0 ? (
              <div className="mt-3 rounded-2xl flex items-center gap-3 bg-espresso px-4 py-3 sm:px-5 sm:py-4">
                <div className="w-10 h-10 rounded-full bg-parchment/95 flex items-center justify-center flex-shrink-0">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 28 28"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="5"
                      y="13"
                      width="18"
                      height="13"
                      rx="3"
                      stroke="#2c241b"
                      strokeWidth="1.8"
                    />
                    <path
                      d="M9 13V10a5 5 0 0 1 10 0v3"
                      stroke="#2c241b"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                    <circle cx="14" cy="19.5" r="2" fill="#2c241b" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <p className="text-parchment font-serif text-lg leading-tight">
                    {releaseLabel ? "Предзаказ" : "Контент защищён"}
                  </p>
                  <p className="text-parchment/80 text-xs sm:text-sm">
                    {releaseLabel
                      ? `Уроки откроются ${releaseLabel}`
                      : "Приобретите курс, чтобы смотреть все уроки"}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {/* Left: content */}
          <div className="order-last lg:order-none lg:col-start-1 lg:row-start-2">
            {/* Description */}
            <section className="mb-10">
              <h2 className="font-serif text-2xl mb-4">О курсе</h2>
              <p className="text-espresso/80 leading-[1.8] text-base">
                {workshop.description}
              </p>
            </section>

            {/* What you learn */}
            <section className="mb-10">
              <h2 className="font-serif text-2xl mb-5">Чему вы научитесь</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {workshop.whatYouLearn.map((item, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: static list, never reordered
                    key={i}
                    className="flex items-start gap-3 p-4 bg-sand rounded-xl border border-espresso/6"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      fill="none"
                      aria-hidden="true"
                      className="flex-shrink-0 mt-0.5 text-terracotta"
                    >
                      <path
                        d="M3.75 9.75l3.5 3.5 7-7.5"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span className="text-espresso/80 text-sm leading-relaxed">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Lessons list */}
            <section className="mb-10">
              <h2 className="font-serif text-2xl mb-5">Программа курса</h2>
              {workshop.lessonsCount > 0 ? (
                <div className="flex items-center gap-4 mb-4 text-sm text-taupe">
                  <span>{formatLessonsCount(workshop.lessonsCount)}</span>
                  <span>·</span>
                  <span>{workshop.duration} видео</span>
                </div>
              ) : null}
              {releaseLabel && workshop.lessonsCount === 0 ? (
                <p className="text-espresso/80 leading-relaxed">
                  Видеоуроки появятся в личном кабинете {releaseLabel}. Что
                  разберём по шагам — в блоке «Чему вы научитесь» выше.
                </p>
              ) : null}
              <div
                className={`border border-espresso/10 rounded-2xl overflow-hidden ${
                  workshop.lessonsCount === 0 ? "hidden" : ""
                }`}
              >
                {workshop.lessons.map((lesson, i) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: lessons are positional, index is used for styling
                    key={i}
                    className={`flex items-center gap-4 px-5 py-4 ${
                      i < workshop.lessons.length - 1
                        ? "border-b border-espresso/8"
                        : ""
                    } ${lesson.free ? "bg-sand/60" : ""}`}
                  >
                    {/* Free preview or locked */}
                    <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-espresso/6">
                      {lesson.free ? (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 14 14"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M5 3.5l5.5 3.5-5.5 3.5V3.5z"
                            fill="#b85c38"
                          />
                        </svg>
                      ) : (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 14 14"
                          fill="none"
                          aria-hidden="true"
                        >
                          <rect
                            x="2"
                            y="6.5"
                            width="10"
                            height="7"
                            rx="1.5"
                            stroke="#8c7b6b"
                            strokeWidth="1.2"
                          />
                          <path
                            d="M4.5 6.5V5a2.5 2.5 0 0 1 5 0v1.5"
                            stroke="#8c7b6b"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-espresso/80 text-sm">
                        {lesson.title}
                      </span>
                      {lesson.free && (
                        <span className="ml-2 text-[11px] text-terracotta label-caps">
                          Бесплатно
                        </span>
                      )}
                    </div>
                    <span className="text-taupe text-xs flex-shrink-0">
                      {formatDurationLabel(lesson.durationSeconds)}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Materials */}
            <section className="mb-10">
              <h2 className="font-serif text-2xl mb-5">Материалы</h2>
              <p className="text-taupe text-sm mb-4">
                Что понадобится для курса:
              </p>
              <ul className="space-y-2">
                {workshop.materials.map((mat, i) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: static list, never reordered
                    key={i}
                    className="flex items-start gap-3 text-espresso/80 text-sm leading-relaxed"
                  >
                    <div className="w-1.5 h-1.5 mt-[0.6em] rounded-full bg-terracotta flex-shrink-0" />
                    {mat}
                  </li>
                ))}
              </ul>
            </section>

            {/* Отзывы участниц из кабинета; пока их нет — отзыв из карточки курса */}
            {reviews.length > 0 ? (
              <section id="reviews" className="mb-10 scroll-mt-24">
                <div className="flex items-baseline justify-between gap-4 mb-5">
                  <h2 className="font-serif text-2xl">Отзывы участниц</h2>
                  <span className="text-sm text-taupe">
                    {reviews.length} {pluralReviews(reviews.length)}
                  </span>
                </div>
                <div className="columns-1 sm:columns-2 gap-6">
                  {reviews.slice(0, 6).map((review, i) => (
                    <ReviewCard key={review.id} review={review} index={i} />
                  ))}
                </div>
                {reviews.length > 6 && (
                  <Link
                    href="/reviews"
                    className="text-sm text-terracotta hover:underline"
                  >
                    Все отзывы →
                  </Link>
                )}
              </section>
            ) : (
              workshop.testimonial && (
                <section className="mb-10">
                  <h2 className="font-serif text-2xl mb-5">Отзыв</h2>
                  <blockquote className="bg-sand rounded-2xl border border-espresso/6 p-6">
                    <p className="font-serif italic text-lg text-espresso leading-relaxed mb-4 text-pretty">
                      &laquo;{workshop.testimonial.text}&raquo;
                    </p>
                    <footer className="text-sm text-taupe">
                      {workshop.testimonial.author}
                    </footer>
                  </blockquote>
                </section>
              )
            )}

            {/* До покупки — посмотреть работы участниц и спросить Ольгу */}
            <CommunityNote
              source="workshop_page"
              title="Посмотрите, что получается у участниц"
              text="В группе Stariva участницы показывают свои работы по мастер-классам, а Ольга отвечает на вопросы. Спросить можно и до покупки."
              className="mb-10"
            />

            {/* FAQ */}
            <section className="mt-12">
              <h2 className="font-serif text-2xl mb-6">Частые вопросы</h2>
              <div className="space-y-4">
                {faqItems.map((item) => (
                  <details
                    key={item.question}
                    className="group border border-espresso/10 rounded-xl overflow-hidden"
                  >
                    <summary className="flex items-center justify-between gap-4 px-5 py-4 cursor-pointer list-none text-espresso font-medium hover:bg-sand transition-colors">
                      <span className="text-sm leading-snug">
                        {item.question}
                      </span>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                        className="flex-shrink-0 transition-transform duration-200 group-open:rotate-180"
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
                    <div className="px-5 pb-4 pt-1 text-taupe text-sm leading-relaxed border-t border-espresso/8">
                      {item.answer}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          </div>

          {/* Right: sticky purchase card (на мобильном — между обложкой и описанием) */}
          <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2">
            <div className="lg:sticky lg:top-24">
              <div className="bg-parchment border border-espresso/10 rounded-2xl overflow-hidden shadow-[0_4px_30px_rgba(44,36,27,0.08)]">
                {/* Mini cover — на мобильном большая обложка уже прямо над карточкой */}
                <div className="relative aspect-video overflow-hidden bg-sand hidden lg:block">
                  <CoverPhoto
                    src={workshop.cover}
                    alt={workshop.title}
                    sizes="380px"
                  />
                </div>

                <div className="p-4 sm:p-6">
                  <div className="flex items-baseline gap-2 mb-6">
                    <span className="font-serif text-4xl text-espresso">
                      {formatPrice(workshop.price)}
                    </span>
                    {releaseLabel ? (
                      <span className="text-sm text-taupe">предзаказ</span>
                    ) : null}
                  </div>
                  {bonus ? (
                    <p className="-mt-3 mb-6 rounded-xl bg-sand px-4 py-3 text-sm leading-relaxed text-espresso">
                      🎁 В подарок к предзаказу — {bonus.title}. Откроется{" "}
                      {bonus.releaseLabel}.
                    </p>
                  ) : null}

                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-6">
                    {(preorder
                      ? [
                          {
                            label: "Старт",
                            value: formatReleaseDate(preorder),
                          },
                          { label: "Доступ", value: "Навсегда" },
                          {
                            label: "Уровень",
                            value: levelLabels[workshop.level],
                          },
                        ]
                      : [
                          {
                            label: "Уроков",
                            value: String(workshop.lessonsCount),
                          },
                          {
                            label: "Время",
                            value: workshop.duration
                              .split(" ")
                              .slice(0, 2)
                              .join(" "),
                          },
                          {
                            label: "Уровень",
                            value: levelLabels[workshop.level],
                          },
                        ]
                    ).map((s) => (
                      <div
                        key={s.label}
                        className="text-center px-1 py-3 sm:p-3 bg-sand rounded-xl"
                      >
                        <div className="font-serif text-sm sm:text-base text-espresso">
                          {s.value}
                        </div>
                        <div className="label-caps text-[11px] text-taupe mt-0.5">
                          {s.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  <WorkshopPurchase
                    slug={workshop.slug}
                    boostyUrl={workshop.boostyUrl}
                    price={workshop.price}
                    title={workshop.title}
                    buyLabel={
                      preorder
                        ? `Оформить предзаказ за ${formatPrice(workshop.price)}`
                        : undefined
                    }
                    buyGoal={preorder ? "workshop_preorder" : undefined}
                    preorder={Boolean(preorder)}
                  />

                  <p className="text-center text-xs text-taupe leading-relaxed">
                    {releaseLabel
                      ? `Уроки откроются ${releaseLabel} · доступ навсегда`
                      : "Доступ навсегда · HD-видео · Все устройства"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Related */}
        {related.length > 0 && (
          <section className="mt-20 pt-12 border-t border-espresso/10">
            <div className="flex items-baseline gap-4 mb-8">
              <h2 className="font-serif text-2xl text-espresso">
                Похожие курсы
              </h2>
              <div className="h-px flex-1 bg-espresso/10" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map((w) => (
                <Link
                  key={w.slug}
                  href={`/workshops/${w.slug}`}
                  className="group flex flex-col bg-parchment border border-espresso/8 rounded-2xl overflow-hidden hover:shadow-[0_8px_30px_rgba(44,36,27,0.08)] hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="relative aspect-video overflow-hidden bg-sand">
                    <Image
                      src={w.cover}
                      alt={w.title}
                      fill
                      sizes="340px"
                      className="object-cover object-[50%_20%] transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-4">
                    <p className="label-caps text-[11px] text-taupe mb-1">
                      {categoryLabels[w.category]}
                    </p>
                    <h3 className="font-serif text-lg text-espresso group-hover:text-terracotta transition-colors mb-1">
                      {w.title}
                    </h3>
                    <p className="font-serif text-base text-terracotta">
                      {formatPrice(w.price)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
