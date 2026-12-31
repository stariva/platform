import {
  BULK_DISCOUNT,
  MAX_ORDER_ITEMS,
  ORDER_ITEM_TYPES,
} from "@/lib/b2b/order";
import { ORDER_STEPS, ORDER_TERMS, WE_DO, WE_DONT } from "@/lib/b2b/terms";
import { CONTACTS } from "@/lib/contacts";
import { SELLER } from "@/lib/legal";
import { SITE_URL } from "@/lib/site-url";
import {
  checklist as designerChecklist,
  faq as designerFaq,
  projectItems,
  projectItemsNote,
  terms,
  termsNote,
  workSteps,
} from "../designers/_data";
import {
  PARTNER_TERMS,
  faq as partnerFaq,
  steps as partnerSteps,
} from "../partners/_data";
import {
  faq as photoshootFaq,
  scenarios as photoshootScenarios,
  steps as photoshootSteps,
} from "../photoshoots/_data";
import {
  advantages as resortAdvantages,
  faq as resortFaq,
  scenarios as resortScenarios,
} from "../resort/_data";

function link(label: string, href: string): string {
  return `[${label.replaceAll("[", "\\[").replaceAll("]", "\\]")}](${href})`;
}

function documentShell(
  title: string,
  summary: string,
  path: string,
  body: string,
): string {
  return `# ${title}

> ${summary}

Canonical: ${SITE_URL}${path}

${body}

## Контакт

- Telegram мастера: ${link(CONTACTS.telegramHandle, CONTACTS.telegramUrl)}
- WhatsApp: ${link("написать в WhatsApp", CONTACTS.whatsappUrl)}
`;
}

function bullets(items: readonly string[]): string {
  return items.map((item) => `- ${item}`).join("\n");
}

function numbered(
  items: readonly { title: string; body?: string; text?: string; desc?: string }[],
): string {
  return items
    .map((item, index) => {
      const text = item.body ?? item.text ?? item.desc ?? "";
      return `${index + 1}. **${item.title}** — ${text}`;
    })
    .join("\n");
}

function faqMarkdown(items: readonly { q: string; a: string }[]): string {
  return items.map((item) => `### ${item.q}\n\n${item.a}`).join("\n\n");
}

/** Markdown-версия страницы о мастере. */
export function aboutMarkdown(): string {
  return documentShell(
    "Ольга Карпычева и Stariva",
    "Stariva — бренд одного мастера. Ольга Карпычева с 2018 года плетёт макраме дома в Подмосковье: одежду, абажуры и декор из натурального хлопка.",
    "/about",
    `## Кто создаёт изделия

Ольга работает одна, без помощников и производства. Каждое изделие она плетёт сама от первого до последнего узла, поэтому ассортимент небольшой, а изготовление на заказ может занимать время.

## Ценности бренда

- Медленная мода: вещь создаётся неделями и служит годами.
- Натуральный хлопок без синтетических добавок.
- Уникальность ручной работы: точных повторов нет.
- Прямое общение с мастером без посредников.

## История

- 2018 — первые узлы и первые абажуры для себя и подруг.
- 2019 — первые заказы через соцсети.
- 2024 — открытие магазина на Ozon.
- Сейчас — одежда, абажуры, декор и обучение в видеоформате на собственном сайте.

## Продавец

${SELLER.shortName}, ${SELLER.status}, ИНН ${SELLER.inn}.`,
  );
}

/** Markdown-версия страницы для небольшого бизнеса. */
export function b2bMarkdown(): string {
  return documentShell(
    "Макраме для бизнеса",
    `Абажуры, панно и кашпо из хлопка для кафе, салонов и гостевых домов: от 1 до ${MAX_ORDER_ITEMS} изделий, скидка ${BULK_DISCOUNT.percent}% от ${BULK_DISCOUNT.minItems} изделий, заказ по фото без выезда.`,
    "/b2b",
    `## Что можно заказать

${ORDER_ITEM_TYPES.map((item) => `- **${item.label}** — ${item.hint}`).join("\n")}

## Основные условия

${bullets(ORDER_TERMS)}

## Что входит

${bullets(WE_DO)}

## Что не входит

${bullets(WE_DONT)}

## Процесс заказа

${numbered(ORDER_STEPS)}

## Типичные помещения

Кофейни и пекарни, небольшие кафе и бары, гостевые дома и апартаменты, салоны, студии, шоурумы. Для отелей и баз отдыха есть отдельная страница: ${link("макраме для отелей и курортов", "/resort")}.`,
  );
}

/** Markdown-версия страницы для дизайнеров интерьера. */
export function designersMarkdown(): string {
  const assortment = projectItems
    .map(
      (item) =>
        `### ${item.title}\n\n${item.body}\n\n- Ориентир цены: ${item.price}\n- Где используется: ${item.zones}\n- Что нужно для спецификации: ${item.spec}`,
    )
    .join("\n\n");

  return documentShell(
    "Stariva для дизайнеров интерьера",
    "Условия сотрудничества с дизайнерами, архитекторами, декораторами и комплектаторами: скидки, образцы, расчёт для сметы, изделия по эскизу и серии для объектов.",
    "/designers",
    `## Условия для дизайнеров

${terms.map((item) => `- **${item.title}** — ${item.body}`).join("\n")}

${termsNote}

## Что можно заказать для проекта

${assortment}

${projectItemsNote}

## Технический чек-лист

${designerChecklist.map((item) => `- **${item.title}** — ${item.body}`).join("\n")}

## Процесс работы

${numbered(workSteps)}

## Частые вопросы

${faqMarkdown(designerFaq)}`,
  );
}

/** Markdown-версия страницы для отелей, баз отдыха и глэмпингов. */
export function resortMarkdown(): string {
  const scenarios = resortScenarios
    .map(
      (scenario) =>
        `### ${scenario.title}\n\n${scenario.body}\n\n${bullets(scenario.items)}`,
    )
    .join("\n\n");

  return documentShell(
    "Макраме для отелей, баз отдыха и глэмпингов",
    `Серии панно, абажуров и кашпо для загородных объектов: до ${MAX_ORDER_ITEMS} изделий в одном заказе, работа по фото, доставка по России, гарантия 12 месяцев.`,
    "/resort",
    `## Сценарии размещения

${scenarios}

## Почему это удобно для объекта

${resortAdvantages.map((item) => `- **${item.title}** — ${item.body}`).join("\n")}

## Основные условия

${bullets(ORDER_TERMS)}

## Частые вопросы

${faqMarkdown(resortFaq)}`,
  );
}

/** Markdown-версия страницы партнёрской рекомендации. */
export function partnersMarkdown(): string {
  return documentShell(
    "Партнёрская рекомендация Stariva",
    `Неформальная программа рекомендаций: клиентка, которая назовёт имя партнёра, получает скидку ${PARTNER_TERMS.clientDiscount} на первый заказ. Без анкет, договоров и обязательств.`,
    "/partners",
    `## Как это работает

${numbered(partnerSteps)}

## Важно понимать

Это не классическая CPA-партнёрка и не обещание денежного вознаграждения. Формат — личная рекомендация: партнёр советует Stariva, клиентка получает скидку, а подбор модели, мерки, сроки и заказ Ольга ведёт сама.

## Частые вопросы

${faqMarkdown(partnerFaq)}`,
  );
}

/** Markdown-версия страницы одежды для фотосессий. */
export function photoshootsMarkdown(): string {
  const scenarios = photoshootScenarios
    .map((scenario) => {
      const tips = bullets(scenario.tips);
      const looks = scenario.looks
        .map((look) => `- ${link(look.name, look.href)}`)
        .join("\n");
      return `### ${scenario.label}: ${scenario.title}\n\n${scenario.description}\n\n**Где особенно подходит:** ${scenario.places}\n\n**Советы по образу:**\n\n${tips}\n\n**Подходящие модели:**\n\n${looks}`;
    })
    .join("\n\n");

  return documentShell(
    "Платья и туники макраме для фотосессий",
    "Одежда макраме ручной работы для съёмок в путешествиях, на свадьбах и у моря. Модель можно заказать по меркам, изменить цвет, длину и подкладку; обычный срок изготовления — 7–14 дней плюс доставка.",
    "/photoshoots",
    `## Сценарии съёмок

${scenarios}

## Как заказать образ к поездке

${numbered(photoshootSteps)}

## Частые вопросы

${faqMarkdown(photoshootFaq)}`,
  );
}

export const staticMarkdownPages = {
  "/about": aboutMarkdown,
  "/b2b": b2bMarkdown,
  "/designers": designersMarkdown,
  "/resort": resortMarkdown,
  "/partners": partnersMarkdown,
  "/photoshoots": photoshootsMarkdown,
} as const;
