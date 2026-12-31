import type { BlogPost } from "./blog/types";
import { cleanDescription } from "./catalog/clean-description";
import type { Product, ProductSubcategory } from "./catalog/types";
import { CONTACTS } from "./contacts";
import {
  IN_STOCK_SHIP_DAYS,
  IN_STOCK_SHIP_DAYS_RANGE,
  isKit,
  isPurchasable,
  pluralItems,
  pluralKits,
  shipsFromHandlingDays,
  shipsFromLabel,
} from "./in-stock";
import { SELLER } from "./legal";
import { madeToOrderLeadTime, madeToOrderLeadTimeDays } from "./made-to-order";
import { categories, formatPrice, productHref } from "./products";
import { SITE_URL } from "./site-url";
import {
  absoluteImageUrl,
  categoryLabels,
  formatDurationLabel,
  formatLessonsCount,
  formatReleaseDateTime,
  isPreorder,
  levelLabels,
  type Workshop,
} from "./workshops-data";

const SITE_NAME = "Stariva";
const LANGUAGE_NOTE = "Основной язык сайта и данных — русский.";

/** Заголовки чистой markdown-версии и связь с индексом llms.txt. */
export function markdownHeaders(
  maxAge = 3600,
  canonicalPath?: string,
  contentNegotiated = false,
): HeadersInit {
  const links = [`</llms.txt>; rel="describedby"`];
  if (canonicalPath) {
    links.push(`<${absoluteUrl(canonicalPath)}>; rel="canonical"`);
  }
  return {
    "Content-Type": "text/markdown; charset=utf-8",
    // HTML-страница и markdown живут на одном внешнем URL при rewrite из
    // proxy. Next.js пока не даёт добавить Accept в Vary самой HTML-страницы,
    // поэтому negotiated markdown нельзя класть в shared cache: иначе при
    // игнорировании Vary браузер мог бы получить markdown вместо HTML.
    "Cache-Control": contentNegotiated
      ? "private, no-store"
      : `public, max-age=${maxAge}, stale-while-revalidate=3600`,
    Link: links.join(", "),
  };
}

export function jsonHeaders(maxAge = 300): HeadersInit {
  return {
    "Cache-Control": `public, max-age=${maxAge}, stale-while-revalidate=3600`,
    Link: `</llms.txt>; rel="describedby"`,
  };
}

/** 503 без кэширования: машинный клиент сможет увидеть восстановление каталога. */
export function temporarilyUnavailable(message: string): Response {
  return new Response(message, {
    status: 503,
    headers: {
      "Cache-Control": "no-store",
      "Retry-After": "3600",
    },
  });
}

function absoluteUrl(pathOrUrl: string): string {
  return new URL(pathOrUrl, SITE_URL).href;
}

function markdownPath(path: string): string {
  return path === "/" ? "/index.md" : `${path}/index.md`;
}

function escapeLinkLabel(label: string): string {
  return label
    .replace(/\\/g, "\\\\")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]");
}

function mdLink(label: string, href: string): string {
  return `[${escapeLinkLabel(label)}](${href})`;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: " ",
    quot: '"',
  };
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    const key = body.toLowerCase();
    if (key.startsWith("#x")) {
      const code = Number.parseInt(key.slice(2), 16);
      return Number.isFinite(code) && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : entity;
    }
    if (key.startsWith("#")) {
      const code = Number.parseInt(key.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : entity;
    }
    return named[key] ?? entity;
  });
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ""));
}

/** Переводит уже безопасный HTML описания товара в простой Markdown. */
export function descriptionMarkdown(html: string): string {
  const cleaned = cleanDescription(html);
  if (!cleaned) return "";

  let text = cleaned
    .replace(
      /<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
      (_match, href: string, label: string) =>
        `${mdLink(oneLine(stripTags(label)) || decodeEntities(href), absoluteUrl(decodeEntities(href)))}`,
    )
    .replace(/<h2[^>]*>/gi, "\n\n## ")
    .replace(/<h3[^>]*>/gi, "\n\n### ")
    .replace(/<h4[^>]*>/gi, "\n\n#### ")
    .replace(/<(?:strong|b)[^>]*>/gi, "**")
    .replace(/<\/(?:strong|b)>/gi, "**")
    .replace(/<(?:em|i)[^>]*>/gi, "*")
    .replace(/<\/(?:em|i)>/gi, "*")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<br\s*\/?>(?=\S)/gi, "\n")
    .replace(/<\/(?:p|div|blockquote|h[1-6])>/gi, "\n\n")
    .replace(/<\/li>/gi, "")
    .replace(/<\/(?:ul|ol)>/gi, "\n");

  text = stripTags(text)
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

function firstDescriptionParagraph(product: Product): string {
  const markdown = descriptionMarkdown(product.description);
  return oneLine(markdown.split(/\n{2,}/)[0] ?? "");
}

function subcategoryName(product: Product): string {
  const category = categories.find((item) => item.slug === product.category);
  const known = category?.subcategories.find(
    (item) => item.slug === product.subcategory,
  )?.name;
  if (known) return known;

  const seasonal: Partial<Record<ProductSubcategory, string>> = {
    ornaments: "Новогодние фигурки",
    ornament_sets: "Наборы новогодних украшений",
    gift_boxes: "Подарочные футляры",
  };
  return seasonal[product.subcategory] ?? product.subcategory;
}

function availabilityStatus(product: Product): string {
  if (isPurchasable(product)) return "in_stock";
  if (product.madeToOrder) return "made_to_order";
  return "out_of_stock";
}

function availabilityLabel(product: Product): string {
  if (isPurchasable(product)) {
    const plural = isKit(product) ? pluralKits : pluralItems;
    const count =
      product.stockAvailable > 0
        ? `, ${product.stockAvailable} ${plural(product.stockAvailable)}`
        : "";
    const shipsFrom = shipsFromLabel(product.slug);
    const shipping = shipsFrom
      ? `отправка с ${shipsFrom}`
      : `отправка за ${IN_STOCK_SHIP_DAYS}`;
    return `В наличии${count}; ${shipping}`;
  }
  if (product.madeToOrder) {
    return `Изготавливается под заказ; срок — ${madeToOrderLeadTime(product)}`;
  }
  return "Нет в наличии";
}

function categoryName(slug: string): string {
  return categories.find((category) => category.slug === slug)?.name ?? slug;
}

function productMarkdownPath(product: Product): string {
  return markdownPath(productHref(product));
}

function workshopMarkdownPath(workshop: Workshop): string {
  return markdownPath(`/workshops/${workshop.slug}`);
}

function articleMarkdownPath(post: BlogPost): string {
  return markdownPath(`/blog/${post.slug}`);
}

/** Опускает заголовки вставляемого документа на два уровня внутрь llms-full. */
function nestMarkdown(markdown: string): string {
  return markdown.replace(/^(#{1,4}) /gm, "##$1 ");
}

/** Корневой индекс по спецификации llms.txt v2: карта, а не полный текст сайта. */
export function llmsTxt(): string {
  return `# Stariva

> Stariva — российский бренд изделий в технике макраме: одежда, сумки, абажуры и интерьерный декор ручной работы из натурального хлопка, а также мастер-классы в видеоуроках. Бренд основан мастером Ольгой Карпычевой и работает с 2018 года. ${LANGUAGE_NOTE}

Base URL: ${SITE_URL}/

Инструкции для LLM и агентов:

- Для актуальных цен, наличия и атрибутов товаров используйте products.json; HTML-страницы и XML-фид — дополнительные источники.
- Для содержания статей используйте markdown-версии страниц из blog/index.md, а не пересказ навигации и вёрстки.
- Для мастер-классов используйте workshops.json и markdown-версии карточек.
- Не выдумывайте цены, сроки, остатки и условия доставки: если факта нет в машиночитаемых данных или на канонической странице, прямо сообщайте о неопределённости и предлагайте контакт мастера.
- Страницы /account, /checkout, /order и /api предназначены для интерактивных пользователей и не являются источниками публичной информации.

## Машиночитаемые данные

- [products.json](/products.json): полный каталог с ценами, наличием, атрибутами, изображениями и ссылками на markdown-карточки
- [products.yml](/products.yml): YML/XML-фид товаров для коммерческих интеграций
- [workshops.json](/workshops.json): мастер-классы с ценами, уровнями, программой и материалами
- [articles.json](/articles.json): индекс статей с датами, аннотациями и ссылками на markdown-версии
- [sitemap.xml](/sitemap.xml): полный список публичных HTML-страниц сайта
- [llms-full.txt](/llms-full.txt): единый большой markdown-корпус для ingestion в RAG/LLM

## Markdown-версии ключевых разделов

- [Обзор Stariva](/index.md): бренд, ассортимент, заказ, доставка, оплата и контакты
- [Каталог](/catalog/index.md): разделы и товары со ссылками на markdown-карточки
- [Мастер-классы](/workshops/index.md): каталог курсов со ссылками на markdown-карточки
- [Блог](/blog/index.md): статьи о макраме, материалах, уходе и интерьере
- [О мастере](/about/index.md): Ольга Карпычева, история и ценности бренда
- [Для бизнеса](/b2b/index.md): условия заказов для кафе, салонов и гостевых домов
- [Дизайнерам](/designers/index.md): скидки, спецификации, эскизы и процесс работы
- [Отелям и курортам](/resort/index.md): серии изделий для загородных объектов
- [Партнёрам](/partners/index.md): условия рекомендации и скидка клиентам
- [Для фотосессий](/photoshoots/index.md): сценарии съёмок, сроки и подбор моделей

## Основные страницы

- [Главная](/): позиционирование бренда и основные разделы
- [Каталог](/catalog): все товары
- [В наличии](/catalog/v-nalichii): готовые изделия, которые можно купить сразу
- [Абажуры](/abazhury): отдельный раздел светильников и абажуров
- [Мастер-классы](/workshops): обучение макраме в видеоуроках
- [Отзывы](/reviews): отзывы покупателей и учениц
- [О мастере](/about): Ольга Карпычева, история и подход бренда
- [Блог](/blog): редакционные статьи

## Услуги и аудитории

- [B2B](/b2b): абажуры, панно и кашпо для кафе, салонов и гостевых домов
- [Дизайнерам интерьера](/designers): условия сотрудничества, бриф и скидки для проектов
- [Отелям и курортам](/resort): серии декора для баз отдыха, глэмпингов и загородных отелей
- [Партнёрам](/partners): неформальная рекомендация со скидкой для клиентов
- [Фотосессии](/photoshoots): одежда макраме для съёмок в путешествиях и на свадьбах
- [Новогодние украшения](/novogodnie-ukrasheniya): сезонная коллекция
- [Новогодние украшения для бизнеса](/novogodnie-ukrasheniya/dlya-biznesa): корпоративные новогодние заказы

## Правовые документы и контакты

- [Публичная оферта](/offer): условия продажи
- [Политика конфиденциальности](/privacy-policy): обработка персональных данных
- [Согласие на обработку персональных данных](/personal-data-consent): текст согласия
- [Telegram мастера](${CONTACTS.telegramUrl}): ${CONTACTS.telegramHandle}, основной канал для индивидуальных вопросов
- [WhatsApp мастера](${CONTACTS.whatsappUrl}): альтернативный канал связи
`;
}

/**
 * Единый корпус для ingestion в RAG/LLM. Это community-конвенция поверх
 * llms.txt: файл намеренно большой, поэтому для обычной навигации важнее
 * короткий /llms.txt и отдельные machine-readable endpoint'ы.
 */
export function llmsFullTxt(
  products: Product[],
  workshops: Workshop[],
  posts: BlogPost[],
  informationPages: string[] = [],
): string {
  const productSections = products
    .map((product) => nestMarkdown(productMarkdown(product)))
    .join("\n\n---\n\n");
  const workshopSections = workshops
    .map((workshop) => nestMarkdown(workshopMarkdown(workshop)))
    .join("\n\n---\n\n");
  const articleSections = posts
    .map((post) => nestMarkdown(articleMarkdown(post)))
    .join("\n\n---\n\n");
  const informationSections = informationPages.length
    ? `## Информационные страницы\n\n${informationPages
        .map(nestMarkdown)
        .join("\n\n---\n\n")}\n\n`
    : "";

  return `# Stariva — полный машиночитаемый корпус

> Единый markdown-документ с обзором бренда, каталогом товаров, мастер-классами и статьями Stariva. Предназначен для ingestion в LLM/RAG, когда удобнее получить содержимое одним файлом. ${LANGUAGE_NOTE}

Base URL: ${SITE_URL}/

Для точечной работы используйте [/llms.txt](/llms.txt), [/products.json](/products.json), [/workshops.json](/workshops.json) и [/articles.json](/articles.json): они короче и позволяют не загружать весь корпус. Не выдумывайте цены, остатки, сроки и условия, которых нет в этом документе.

## Обзор бренда

${nestMarkdown(homeMarkdown())}

${informationSections}## Индекс каталога

${nestMarkdown(catalogIndexMarkdown(products))}

## Карточки товаров

${productSections}

## Индекс мастер-классов

${nestMarkdown(workshopsIndexMarkdown(workshops))}

## Карточки мастер-классов

${workshopSections}

## Индекс статей

${nestMarkdown(blogIndexMarkdown(posts))}

## Статьи

${articleSections}
`;
}

/** Markdown-обзор бренда для /index.md. */
export function homeMarkdown(): string {
  const categoryLines = categories.map(
    (category) =>
      `- ${mdLink(category.name, `/catalog/${category.slug}`)}: ${oneLine(category.description)}. Разделы: ${category.subcategories.map((item) => item.name).join(", ")}.`,
  );

  return `# Stariva — макраме ручной работы

> Stariva — бренд одного мастера, Ольги Карпычевой. С 2018 года она плетёт из натурального хлопкового шнура одежду, сумки, абажуры и интерьерный декор, а также записывает мастер-классы в видеоуроках. ${LANGUAGE_NOTE}

Canonical: ${SITE_URL}/

## Что продаёт Stariva

${categoryLines.join("\n")}

Сезонная коллекция — [новогодние украшения](/novogodnie-ukrasheniya) с народными орнаментами. Отдельный популярный раздел — [абажуры](/abazhury).

## Как покупать

- Готовые изделия можно положить в корзину и оплатить на сайте; актуальный список — [в наличии](/catalog/v-nalichii).
- Большинство моделей можно изготовить под заказ с изменением размера и цвета; одежда плетётся по меркам покупателя.
- Для нестандартного проекта лучше написать мастеру в Telegram: ${mdLink(CONTACTS.telegramHandle, CONTACTS.telegramUrl)}.

## Доставка и оплата

- Готовые изделия отправляются обычно в течение 1–2 дней.
- Доставка по России оформляется через пункты выдачи Ozon; стоимость и срок видны при оформлении до оплаты.
- Оплата на сайте проходит через защищённую страницу ЮKassa.
- Точные условия продажи — в [публичной оферте](/offer).

## Мастер-классы

Stariva продаёт мастер-классы в видеоуроках с доступом в личном кабинете. Каталог — [workshops](/workshops), машиночитаемая версия — [workshops.json](/workshops.json).

## Материалы и уход

Изделия выполняются из натурального хлопкового шнура без синтетических добавок. Пыль лучше удалять мягкой щёткой или феном на холодном режиме; пятна убирать точечно влажной губкой с мягким мылом, не растирая. Полное замачивание не рекомендуется: хлопок может дать усадку, а деревянные и металлические детали — деформироваться.

## Контакты

- Мастер и основатель: Ольга Карпычева
- Telegram: ${mdLink(CONTACTS.telegramHandle, CONTACTS.telegramUrl)}
- WhatsApp: ${mdLink("написать в WhatsApp", CONTACTS.whatsappUrl)}
- Телефон: ${SELLER.phone}
- Email: ${SELLER.email}
- Режим работы: ${CONTACTS.hours}

## Юридическая информация

Продавец: ${SELLER.shortName}, ${SELLER.status}, ИНН ${SELLER.inn}.
`;
}

/** Markdown-индекс каталога со ссылками на карточки товаров. */
export function catalogIndexMarkdown(products: Product[]): string {
  const sections = categories
    .map((category) => {
      const items = products.filter(
        (product) => product.category === category.slug,
      );
      const lines = items.map(
        (product) =>
          `- ${mdLink(product.name, productMarkdownPath(product))}: ${formatPrice(product.price, product.currency)}; ${availabilityLabel(product)}. ${oneLine(product.shortDescription)}`,
      );
      return `## ${category.name}\n\n${oneLine(category.description)}\n\n${lines.join("\n")}`;
    })
    .join("\n\n");

  return `# Каталог Stariva

> Машиночитаемый индекс всех опубликованных товаров Stariva. Для программного разбора используйте products.json; этот файл предназначен для чтения LLM и людей.

Base URL: ${SITE_URL}/

${sections}

## Дополнительные данные

- ${mdLink("products.json", "/products.json")}: тот же каталог в JSON
- ${mdLink("products.yml", "/products.yml")}: YML/XML-фид
- ${mdLink("Готовые изделия", "/catalog/v-nalichii")}: HTML-страница товаров в наличии
`;
}

/** Markdown-версия одной карточки товара без навигации и интерактивной вёрстки. */
export function productMarkdown(product: Product): string {
  const href = productHref(product);
  const description = descriptionMarkdown(product.description);
  const facts = [
    `- Цена: ${formatPrice(product.price, product.currency)}`,
    product.oldPrice
      ? `- Цена до скидки: ${formatPrice(product.oldPrice, product.currency)}`
      : null,
    `- Доступность: ${availabilityLabel(product)}`,
    `- Раздел: ${categoryName(product.category)} / ${subcategoryName(product)}`,
    product.material ? `- Материал: ${product.material}` : null,
    product.dimensions ? `- Размеры: ${product.dimensions}` : null,
    product.color ? `- Цвет: ${product.color}` : null,
    product.sizes?.length
      ? `- Варианты размеров: ${product.sizes.join(", ")}`
      : null,
    product.madeToOrder
      ? `- Срок изготовления под заказ: ${madeToOrderLeadTime(product)}`
      : null,
    product.bestFor ? `- Лучше всего для: ${product.bestFor}` : null,
    product.ideaAuthor ? `- Автор идеи: ${product.ideaAuthor}` : null,
  ].filter((line): line is string => Boolean(line));

  const highlights = product.highlights?.length
    ? `## Преимущества\n\n${product.highlights.map((item) => `- ${item}`).join("\n")}\n\n`
    : "";
  const care = product.careInstructions
    ? `## Уход\n\n${product.careInstructions}\n\n`
    : "";
  const images = product.images.length
    ? `## Изображения\n\n${product.images.map((src, index) => `- ${mdLink(`Изображение ${index + 1}`, absoluteImageUrl(SITE_URL, src))}`).join("\n")}\n\n`
    : "";

  return `# ${product.name}

> ${oneLine(product.shortDescription) || firstDescriptionParagraph(product)}

Canonical: ${absoluteUrl(href)}

${facts.join("\n")}

## Описание

${description || oneLine(product.shortDescription)}

${highlights}${care}${images}## Покупка

- HTML-карточка: ${mdLink(product.name, href)}
- Каталог: ${mdLink(categoryName(product.category), `/catalog/${product.category}`)}
- Контакт мастера для индивидуального варианта: ${mdLink(CONTACTS.telegramHandle, CONTACTS.telegramUrl)}
`;
}

/** Markdown-индекс мастер-классов. */
export function workshopsIndexMarkdown(workshops: Workshop[]): string {
  const lines = workshops.map((workshop) => {
    const price =
      workshop.price === 0 ? "бесплатно" : formatPrice(workshop.price);
    return `- ${mdLink(workshop.title, workshopMarkdownPath(workshop))}: ${categoryLabels[workshop.category]}, уровень «${levelLabels[workshop.level]}», ${price}; ${formatLessonsCount(workshop.lessonsCount)}, ${workshop.duration}. ${oneLine(workshop.subtitle)}`;
  });

  return `# Мастер-классы Stariva

> Каталог мастер-классов в видеоуроках. Доступ предоставляется в личном кабинете на сайте, обычно навсегда.

Base URL: ${SITE_URL}/

${lines.join("\n")}

## Дополнительные данные

- ${mdLink("workshops.json", "/workshops.json")}: машиночитаемая версия каталога
- ${mdLink("HTML-каталог", "/workshops")}: страница для покупателей
`;
}

/** Markdown-версия карточки мастер-класса без навигации и виджетов покупки. */
export function workshopMarkdown(workshop: Workshop): string {
  const href = `/workshops/${workshop.slug}`;
  const preorder = isPreorder(workshop) && workshop.releaseAt;
  const facts = [
    `- Категория: ${categoryLabels[workshop.category]}`,
    `- Уровень: ${levelLabels[workshop.level]}`,
    `- Цена: ${workshop.price === 0 ? "Бесплатно" : formatPrice(workshop.price)}`,
    workshop.regularPrice
      ? `- Обычная цена после старта: ${formatPrice(workshop.regularPrice)}`
      : null,
    workshop.lessonsCount > 0
      ? `- Объём: ${formatLessonsCount(workshop.lessonsCount)}, ${workshop.duration}`
      : null,
    preorder
      ? `- Статус: предзаказ, уроки откроются ${formatReleaseDateTime(workshop.releaseAt ?? "")}`
      : "- Статус: уроки доступны после покупки",
  ].filter((line): line is string => Boolean(line));

  const learn = workshop.whatYouLearn.length
    ? `## Чему научитесь\n\n${workshop.whatYouLearn.map((item) => `- ${item}`).join("\n")}\n\n`
    : "";
  const materials = workshop.materials.length
    ? `## Материалы\n\n${workshop.materials.map((item) => `- ${item}`).join("\n")}\n\n`
    : "";
  const lessons = workshop.lessons.length
    ? `## Программа\n\n${workshop.lessons
        .map(
          (lesson, index) =>
            `${index + 1}. ${lesson.title} — ${formatDurationLabel(lesson.durationSeconds)}${lesson.free ? " (бесплатный предпросмотр)" : ""}`,
        )
        .join("\n")}\n\n`
    : "";

  return `# ${workshop.title}

> ${oneLine(workshop.subtitle || workshop.description)}

Canonical: ${absoluteUrl(href)}

${facts.join("\n")}

## Описание

${workshop.description}

${learn}${materials}${lessons}## Покупка и доступ

- HTML-страница курса: ${mdLink(workshop.title, href)}
- Каталог мастер-классов: ${mdLink("Мастер-классы Stariva", "/workshops")}
- Вопрос о курсе мастеру: ${mdLink(CONTACTS.telegramHandle, CONTACTS.telegramUrl)}
`;
}

/** Markdown-индекс блога. */
export function blogIndexMarkdown(posts: BlogPost[]): string {
  const lines = posts.map(
    (post) =>
      `- ${mdLink(post.title, articleMarkdownPath(post))}: ${post.date}, ${post.category}. ${oneLine(post.excerpt)}`,
  );

  return `# Блог Stariva

> Статьи о макраме, натуральных материалах, уходе за изделиями, интерьере и обучении. Каждая ссылка ведёт на чистую markdown-версию статьи.

Base URL: ${SITE_URL}/

${lines.join("\n")}

## Дополнительные данные

- ${mdLink("articles.json", "/articles.json")}: индекс статей в JSON
- ${mdLink("HTML-блог", "/blog")}: страница для читателей
`;
}

/** Markdown-версия одной статьи без навигации, футера и рекламных блоков. */
export function articleMarkdown(post: BlogPost): string {
  const href = `/blog/${post.slug}`;
  const body = post.content
    .map((block) => {
      switch (block.type) {
        case "paragraph":
          return block.text ?? "";
        case "heading":
          return `## ${block.text ?? ""}`;
        case "image": {
          const image = block.src
            ? `![${block.alt ?? post.title}](${absoluteImageUrl(SITE_URL, block.src)})`
            : "";
          return block.caption ? `${image}\n\n*${block.caption}*` : image;
        }
        case "quote":
          return `> ${block.text ?? ""}`;
        case "cta":
          return `- ${mdLink(block.label ?? "Перейти", block.href ?? "/catalog")}: ${block.text ?? ""}`;
        default:
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");

  return `# ${post.title}

> ${oneLine(post.excerpt)}

Canonical: ${absoluteUrl(href)}

- Категория: ${post.category}
- Дата публикации: ${post.date}
- Время чтения: ${post.readTime}

![${post.title}](${absoluteImageUrl(SITE_URL, post.coverImage)})

${body}

## Связанные страницы

- ${mdLink("Блог Stariva", "/blog")}
- ${mdLink("Каталог Stariva", "/catalog")}
`;
}

/** JSON-представление каталога для LLM, поисковых агентов и интеграций. */
export function productsJson(products: Product[], now = new Date()) {
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    source: `${SITE_URL}/products.json`,
    vendor: {
      name: SITE_NAME,
      url: SITE_URL,
      language: "ru",
      country: "RU",
    },
    products: products.map((product) => ({
      id: product.id,
      slug: product.slug,
      name: product.name,
      url: absoluteUrl(productHref(product)),
      markdownUrl: absoluteUrl(productMarkdownPath(product)),
      shortDescription: product.shortDescription,
      description: descriptionMarkdown(product.description),
      price: {
        amount: product.price,
        currency: product.currency,
        oldAmount: product.oldPrice,
      },
      availability: {
        status: availabilityStatus(product),
        label: availabilityLabel(product),
        purchasableNow: isPurchasable(product),
        inStock: product.inStock,
        stockAvailable: product.stockAvailable,
        madeToOrder: product.madeToOrder,
        leadTimeDays: product.madeToOrder
          ? madeToOrderLeadTimeDays(product)
          : undefined,
        handlingTimeDays: isPurchasable(product)
          ? (shipsFromHandlingDays(product.slug) ?? IN_STOCK_SHIP_DAYS_RANGE)
          : undefined,
      },
      category: {
        slug: product.category,
        name: categoryName(product.category),
      },
      subcategory: {
        slug: product.subcategory,
        name: subcategoryName(product),
      },
      attributes: {
        material: product.material,
        dimensions: product.dimensions,
        color: product.color,
        sizes: product.sizes,
        careInstructions: product.careInstructions,
        bestFor: product.bestFor,
        highlights: product.highlights,
        ideaAuthor: product.ideaAuthor,
      },
      images: product.images.map((src) => absoluteImageUrl(SITE_URL, src)),
      featured: Boolean(product.featured),
    })),
  };
}

/** JSON-представление каталога мастер-классов. */
export function workshopsJson(workshops: Workshop[], now = new Date()) {
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    source: `${SITE_URL}/workshops.json`,
    vendor: {
      name: SITE_NAME,
      url: SITE_URL,
      language: "ru",
      country: "RU",
    },
    workshops: workshops.map((workshop) => ({
      slug: workshop.slug,
      title: workshop.title,
      subtitle: workshop.subtitle,
      url: absoluteUrl(`/workshops/${workshop.slug}`),
      markdownUrl: absoluteUrl(workshopMarkdownPath(workshop)),
      category: {
        slug: workshop.category,
        name: categoryLabels[workshop.category],
      },
      level: {
        slug: workshop.level,
        name: levelLabels[workshop.level],
      },
      price: {
        amount: workshop.price,
        currency: "RUB",
        regularAmount: workshop.regularPrice,
      },
      duration: workshop.duration,
      lessonsCount: workshop.lessonsCount,
      preorder: isPreorder(workshop),
      releaseAt: workshop.releaseAt,
      description: workshop.description,
      whatYouLearn: workshop.whatYouLearn,
      materials: workshop.materials,
      lessons: workshop.lessons.map((lesson, index) => ({
        index: index + 1,
        title: lesson.title,
        durationSeconds: lesson.durationSeconds,
        freePreview: lesson.free,
      })),
      cover: absoluteImageUrl(SITE_URL, workshop.cover),
      previewImage: absoluteImageUrl(SITE_URL, workshop.previewImage),
      featured: Boolean(workshop.featured),
    })),
  };
}

/** JSON-индекс статей: полный текст доступен по markdownUrl. */
export function articlesJson(posts: BlogPost[], now = new Date()) {
  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    source: `${SITE_URL}/articles.json`,
    vendor: {
      name: SITE_NAME,
      url: SITE_URL,
      language: "ru",
      country: "RU",
    },
    articles: posts.map((post) => ({
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      date: post.date,
      readTime: post.readTime,
      category: post.category,
      url: absoluteUrl(`/blog/${post.slug}`),
      markdownUrl: absoluteUrl(articleMarkdownPath(post)),
      coverImage: absoluteImageUrl(SITE_URL, post.coverImage),
    })),
  };
}
