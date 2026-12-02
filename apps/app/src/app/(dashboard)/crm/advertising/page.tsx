import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@stariva/ui";
import { Alert, AlertDescription, AlertTitle, Badge } from "@stariva/ui/reui";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdsDailyChart } from "~/components/crm/ads-daily-chart";
import {
  CHANNEL_LABELS,
  costPer,
  formatDay,
  payback,
  paybackTone,
  profitTone,
  rubles,
  sourceLabel,
} from "~/components/crm/crm-meta";
import { PeriodPicker, resolvePeriod } from "~/components/crm/period";
import { Stat } from "~/components/crm/stat";
import { SiteHeader } from "~/components/layout";
import { api } from "~/orpc/server";

export const dynamic = "force-dynamic";

type Report = Awaited<ReturnType<typeof api.admin.crm.advertising>>;
type Metrics = Report["direct"]["campaigns"][number];
type TrafficMetric = Pick<
  Metrics,
  | "impressions"
  | "clicks"
  | "ctr"
  | "cpc"
  | "cost"
  | "conversions"
  | "conversionCost"
>;

const money = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat("ru-RU");
const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

const CHANNEL_EXTRA_LABELS: Record<string, string> = {
  untracked: "Метки без кампании",
  none: "Не с рекламы",
};
const NETWORK_LABELS: Record<string, string> = {
  SEARCH: "Поиск",
  AD_NETWORK: "РСЯ",
  unknown: "Неизвестно",
};
const DEVICE_LABELS: Record<string, string> = {
  DESKTOP: "Компьютер",
  MOBILE: "Телефон",
  TABLET: "Планшет",
  TV: "ТВ",
  unknown: "Неизвестно",
};
const GENDER_LABELS: Record<string, string> = {
  GENDER_MALE: "Мужчины",
  GENDER_FEMALE: "Женщины",
  UNKNOWN: "Неизвестно",
};
const AGE_LABELS: Record<string, string> = {
  AGE_18_24: "18–24",
  AGE_25_34: "25–34",
  AGE_35_44: "35–44",
  AGE_45_54: "45–54",
  AGE_55: "55+",
  UNKNOWN: "Неизвестно",
};
const INCOME_LABELS: Record<string, string> = {
  VERY_HIGH: "Очень высокий",
  HIGH: "Высокий",
  ABOVE_AVERAGE: "Выше среднего",
  OTHER: "Остальные",
  UNKNOWN: "Неизвестно",
};

function channelLabel(channel: string) {
  return (
    CHANNEL_LABELS[channel as keyof typeof CHANNEL_LABELS] ??
    CHANNEL_EXTRA_LABELS[channel] ??
    channel
  );
}

const percent = (value: number | null) =>
  value == null ? "—" : `${decimal.format(value)}%`;
const price = (value: number | null) =>
  value == null ? "—" : money.format(value);
const count = (value: number) => integer.format(Math.round(value));
const roi = (value: number | null) =>
  value == null ? "—" : `×${decimal.format(value)}`;

function toneByRoi(value: number | null) {
  if (value == null) return "";
  return value >= 1
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-destructive";
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <p className="text-muted-foreground max-w-4xl text-sm leading-relaxed">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}

function TableShell({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="max-h-[560px] overflow-auto">
        <Table>{children}</Table>
      </div>
    </div>
  );
}

function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        className="text-muted-foreground py-8 text-center"
      >
        {text}
      </TableCell>
    </TableRow>
  );
}

function MetricCells({ row }: { row: TrafficMetric }) {
  return (
    <>
      <TableCell className="text-right tabular-nums">
        {count(row.impressions)}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {count(row.clicks)}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {percent(row.ctr)}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {price(row.cpc)}
      </TableCell>
      <TableCell className="text-right font-medium tabular-nums">
        {money.format(row.cost)}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {decimal.format(row.conversions)}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {price(row.conversionCost)}
      </TableCell>
    </>
  );
}

/** Полная рекламная аналитика: финансы CRM и эксплуатационные срезы Директа. */
export default async function AdvertisingReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    period?: string | string[];
    from?: string | string[];
    to?: string | string[];
  }>;
}) {
  const { today, preset, range } = resolvePeriod(await searchParams);
  const report = await api.admin.crm.advertising(range);
  const { totals, direct } = report;

  const nav = [
    ["channels", "Каналы"],
    ["daily", "Динамика"],
    ["funnel", "Воронка"],
    ["queries", "Запросы"],
    ["placements", "Площадки"],
    ["ads", "Объявления"],
    ["audience", "Аудитория"],
    ["cohorts", "Когорты"],
    ["campaigns", "Кампании"],
  ] as const;

  return (
    <>
      <SiteHeader title="Отчёты по рекламе" />
      <div className="space-y-8 px-4 pb-12 lg:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Рекламная аналитика
            </h1>
            <p className="text-muted-foreground max-w-4xl text-sm leading-relaxed">
              Деньги и покупатели считаются по CRM, трафик — по выгрузке
              Яндекс.Директа. Конверсии Директа показывают цели рекламного
              кабинета и не равны оплаченным заказам: финальный результат
              смотрите в колонках CRM.
            </p>
          </div>
          <nav aria-label="Разделы отчёта" className="flex flex-wrap gap-1.5">
            {nav.map(([href, label]) => (
              <a
                key={href}
                href={`#${href}`}
                className="rounded-full border bg-background px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                {label}
              </a>
            ))}
            <Link
              href="/crm/direct-expenses"
              className="rounded-full border bg-background px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              Списания
            </Link>
          </nav>
        </div>

        <PeriodPicker
          basePath="/crm/advertising"
          preset={preset}
          range={range}
          today={today}
        />

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Расход на рекламу" value={rubles.format(totals.spend)} />
          <Stat
            label="Выручка с рекламы"
            value={rubles.format(totals.revenue)}
            hint={`Оплаченных заказов: ${totals.paidDeals}`}
          />
          <Stat
            label="Окупаемость"
            value={roi(totals.payback)}
            tone={toneByRoi(totals.payback)}
            hint="Рублей выручки на рубль рекламы"
          />
          <Stat
            label="Прибыль после рекламы"
            value={rubles.format(totals.profit)}
            tone={profitTone(totals.profit)}
            hint={`Затраты на заказы: ${rubles.format(totals.costs)}`}
          />
          <Stat
            label="Новые покупатели"
            value={totals.buyers}
            hint={`Обратились впервые: ${totals.leads}`}
          />
          <Stat
            label="Цена покупателя"
            value={costPer(totals.spend, totals.buyers)}
            hint="Расход / новые покупатели"
          />
          <Stat
            label="Клики Директа"
            value={count(direct.totals.clicks)}
            hint={`CTR ${percent(direct.totals.ctr)} · CPC ${price(direct.totals.cpc)}`}
          />
          <Stat
            label="Конверсии Директа"
            value={decimal.format(direct.totals.conversions)}
            hint={`Цена конверсии ${price(direct.totals.conversionCost)}`}
          />
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          {report.alerts.map((alert) => (
            <Alert key={`${alert.title}-${alert.detail}`} variant={alert.tone}>
              <AlertTitle>{alert.title}</AlertTitle>
              <AlertDescription>
                {alert.detail}{" "}
                {alert.href && (
                  <Link
                    href={alert.href}
                    className="font-medium underline underline-offset-4"
                  >
                    Открыть
                  </Link>
                )}
              </AlertDescription>
            </Alert>
          ))}
        </div>

        <Section
          id="channels"
          title="1. Эффективность каналов"
          description="Главный финансовый срез: куда ушли деньги и что каждый канал вернул. «Метки без кампании» — рекламные переходы, которые ещё не привязаны к карточке кампании."
        >
          <TableShell>
            <TableHeader>
              <TableRow>
                <TableHead>Канал</TableHead>
                <TableHead className="text-right">Расход</TableHead>
                <TableHead className="text-right">Обратились</TableHead>
                <TableHead className="text-right">Покупатели</TableHead>
                <TableHead className="text-right">Цена покупателя</TableHead>
                <TableHead className="text-right">Заказы</TableHead>
                <TableHead className="text-right">Выручка</TableHead>
                <TableHead className="text-right">Окупаемость</TableHead>
                <TableHead className="text-right">Прибыль</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.channels.length === 0 && (
                <EmptyRow
                  colSpan={9}
                  text="За выбранный период нет данных по рекламным каналам"
                />
              )}
              {report.channels.map((row) => (
                <TableRow key={row.channel}>
                  <TableCell className="font-medium whitespace-normal">
                    {channelLabel(row.channel)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rubles.format(row.spend)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.leads}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.buyers}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {costPer(row.spend, row.buyers)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.paidDeals}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {rubles.format(row.revenue)}
                  </TableCell>
                  <TableCell
                    className={`text-right tabular-nums ${toneByRoi(row.payback)}`}
                  >
                    {roi(row.payback)}
                  </TableCell>
                  <TableCell
                    className={`text-right font-medium tabular-nums ${profitTone(row.profit)}`}
                  >
                    {rubles.format(row.profit)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableShell>
        </Section>

        <Section
          id="daily"
          title="2. Динамика по дням"
          description="Расход показан по дню списания, выручка — по дню поступления денег. Резкие провалы и всплески помогают поймать момент, когда кампания начала сливать бюджет."
        >
          <Card>
            <CardHeader>
              <CardTitle>Расход, выручка и прибыль</CardTitle>
              <CardDescription>
                Дни без данных тоже показаны, чтобы были видны паузы в рекламе.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AdsDailyChart days={report.daily} />
            </CardContent>
          </Card>
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="max-h-[360px] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>День</TableHead>
                    <TableHead className="text-right">Расход</TableHead>
                    <TableHead className="text-right">Лиды</TableHead>
                    <TableHead className="text-right">Покупатели</TableHead>
                    <TableHead className="text-right">Выручка</TableHead>
                    <TableHead className="text-right">Прибыль</TableHead>
                    <TableHead className="text-right">Показы Директа</TableHead>
                    <TableHead className="text-right">Клики</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.daily.length === 0 && (
                    <EmptyRow colSpan={8} text="Нет дней в выбранном периоде" />
                  )}
                  {[...report.daily].reverse().map((row) => (
                    <TableRow key={row.date}>
                      <TableCell className="font-medium whitespace-nowrap">
                        {formatDay(row.date)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {rubles.format(row.spend)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.leads}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.buyers}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {rubles.format(row.revenue)}
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${profitTone(row.profit)}`}
                      >
                        {rubles.format(row.profit)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {count(row.directImpressions)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {count(row.directClicks)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </Section>

        <Section
          id="funnel"
          title="3. Воронка Яндекс.Директа"
          description="Путь от показа до денег в CRM. Если CTR низкий — проблема в объявлении; если клики есть, а сессий мало — в загрузке сайта; если сессии есть, а покупателей нет — в посадочной или оффере."
        >
          <TableShell>
            <TableHeader>
              <TableRow>
                <TableHead>Кампания</TableHead>
                <TableHead className="text-right">Показы</TableHead>
                <TableHead className="text-right">Клики</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">CPC</TableHead>
                <TableHead className="text-right">Расход</TableHead>
                <TableHead className="text-right">Конв.</TableHead>
                <TableHead className="text-right">Цена конв.</TableHead>
                <TableHead className="text-right">Сессии</TableHead>
                <TableHead className="text-right">Отказы</TableHead>
                <TableHead className="text-right">Покупатели CRM</TableHead>
                <TableHead className="text-right">Выручка CRM</TableHead>
                <TableHead className="text-right">ROI CRM</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {direct.campaigns.length === 0 && (
                <EmptyRow
                  colSpan={13}
                  text="За выбранный период нет выгрузки Директа"
                />
              )}
              {direct.campaigns.map((row) => (
                <TableRow key={row.directCampaignId}>
                  <TableCell className="min-w-[240px] whitespace-normal">
                    {row.crmCampaignId ? (
                      <Link
                        href={`/crm/campaigns/${row.crmCampaignId}`}
                        className="font-medium hover:underline"
                      >
                        {row.crmName ?? row.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{row.name}</span>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="text-muted-foreground text-xs">
                        ID {row.directCampaignId}
                      </span>
                      {!row.crmCampaignId && (
                        <Badge variant="warning-light" size="sm">
                          не привязана
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <MetricCells row={row} />
                  <TableCell className="text-right tabular-nums">
                    {count(row.sessions)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {percent(row.bounceRate)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {row.crmBuyers}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {rubles.format(row.crmRevenue)}
                  </TableCell>
                  <TableCell
                    className={`text-right font-medium tabular-nums ${toneByRoi(row.crmPayback)}`}
                  >
                    {roi(row.crmPayback)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableShell>
        </Section>

        <Section
          id="queries"
          title="4. Поисковые запросы"
          description="Реальные запросы людей. Строки с крупным расходом и нулевыми конверсиями — первые кандидаты в минус-слова или на изменение соответствия ключевой фразы."
        >
          <TableShell>
            <TableHeader>
              <TableRow>
                <TableHead>Запрос</TableHead>
                <TableHead>Кампания / фраза</TableHead>
                <TableHead className="text-right">Показы</TableHead>
                <TableHead className="text-right">Клики</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">CPC</TableHead>
                <TableHead className="text-right">Расход</TableHead>
                <TableHead className="text-right">Конв.</TableHead>
                <TableHead className="text-right">Цена конв.</TableHead>
                <TableHead className="text-right">Действие</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {direct.queries.length === 0 && (
                <EmptyRow
                  colSpan={10}
                  text="За период нет поисковых запросов"
                />
              )}
              {direct.queries.map((row) => (
                <TableRow key={`${row.directCampaignId}-${row.query}`}>
                  <TableCell className="min-w-[260px] max-w-[420px] font-medium whitespace-normal">
                    {row.query}
                  </TableCell>
                  <TableCell className="min-w-[220px] max-w-[320px] whitespace-normal">
                    <div>{row.campaignName ?? "—"}</div>
                    {(row.matchedKeyword || row.criterion) && (
                      <div className="text-muted-foreground mt-1 text-xs">
                        {row.matchedKeyword ?? row.criterion}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {count(row.impressions)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {count(row.clicks)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {percent(row.ctr)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {price(row.cpc)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {money.format(row.cost)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {decimal.format(row.conversions)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {price(row.conversionCost)}
                  </TableCell>
                  <TableCell className="text-right">
                    {row.needsNegative ? (
                      <Badge variant="destructive-light" size="sm">
                        проверить
                      </Badge>
                    ) : row.conversions > 0 ? (
                      <Badge variant="success-light" size="sm">
                        работает
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableShell>
        </Section>

        <Section
          id="placements"
          title="5. Площадки и сети"
          description="Сравнение поиска, РСЯ и конкретных площадок. Дорогие площадки с нулевыми конверсиями стоит исключать в Директе."
        >
          <TableShell>
            <TableHeader>
              <TableRow>
                <TableHead>Сеть</TableHead>
                <TableHead>Площадка</TableHead>
                <TableHead className="text-right">Показы</TableHead>
                <TableHead className="text-right">Клики</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">CPC</TableHead>
                <TableHead className="text-right">Расход</TableHead>
                <TableHead className="text-right">Конв.</TableHead>
                <TableHead className="text-right">Цена конв.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {direct.placements.length === 0 && (
                <EmptyRow colSpan={9} text="Нет данных по площадкам" />
              )}
              {direct.placements.map((row) => (
                <TableRow
                  key={`${row.network}-${row.placement}-${row.externalNetworkName}`}
                >
                  <TableCell>
                    <Badge
                      variant={
                        row.network === "SEARCH"
                          ? "info-light"
                          : "primary-light"
                      }
                      size="sm"
                    >
                      {NETWORK_LABELS[row.network] ?? row.network}
                    </Badge>
                  </TableCell>
                  <TableCell className="min-w-[220px] max-w-[380px] font-medium whitespace-normal">
                    {row.externalNetworkName ||
                      row.placement ||
                      "Внутренние площадки Яндекса"}
                  </TableCell>
                  <MetricCells row={row} />
                </TableRow>
              ))}
            </TableBody>
          </TableShell>
        </Section>

        <Section
          id="ads"
          title="6. Объявления и группы"
          description="Срез по группам и объявлениям. Он показывает, какие тексты и форматы дают дешёвые целевые клики, а какие только тратят бюджет."
        >
          <TableShell>
            <TableHeader>
              <TableRow>
                <TableHead>Группа / объявление</TableHead>
                <TableHead>Кампания</TableHead>
                <TableHead className="text-right">Показы</TableHead>
                <TableHead className="text-right">Клики</TableHead>
                <TableHead className="text-right">CTR</TableHead>
                <TableHead className="text-right">CPC</TableHead>
                <TableHead className="text-right">Расход</TableHead>
                <TableHead className="text-right">Конв.</TableHead>
                <TableHead className="text-right">Цена конв.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {direct.ads.length === 0 && (
                <EmptyRow colSpan={9} text="Нет данных по объявлениям" />
              )}
              {direct.ads.map((row) => (
                <TableRow
                  key={`${row.directCampaignId}-${row.adGroupId}-${row.adId}-${row.adFormat}`}
                >
                  <TableCell className="min-w-[240px] max-w-[380px] whitespace-normal">
                    <div className="font-medium">
                      {row.adGroupName ?? "Группа без названия"}
                    </div>
                    <div className="text-muted-foreground mt-1 text-xs">
                      {row.adFormat || "объявление"} · ID {row.adId ?? "—"}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[180px] whitespace-normal text-muted-foreground">
                    {row.campaignName ?? "—"}
                  </TableCell>
                  <MetricCells row={row} />
                </TableRow>
              ))}
            </TableBody>
          </TableShell>
        </Section>

        <Section
          id="audience"
          title="7. Аудитория"
          description="Технические и социально-демографические срезы Директа. Они помогают заметить нецелевой трафик: например, дорогие регионы, устройства или возрастные группы без конверсий."
        >
          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="min-w-0 gap-0 py-0">
              <CardHeader className="px-4 py-4">
                <CardTitle className="text-base">Устройства</CardTitle>
                <CardDescription>
                  Где люди видят и открывают рекламу.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Устройство</TableHead>
                      <TableHead className="text-right">Клики</TableHead>
                      <TableHead className="text-right">CPC</TableHead>
                      <TableHead className="pr-4 text-right">Конв.</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {direct.devices.length === 0 && (
                      <EmptyRow colSpan={4} text="Нет данных" />
                    )}
                    {direct.devices.map((row) => (
                      <TableRow key={`${row.device}-${row.mobilePlatform}`}>
                        <TableCell className="pl-4 font-medium">
                          {DEVICE_LABELS[row.device] ?? row.device}
                          {row.mobilePlatform && (
                            <span className="text-muted-foreground block text-xs">
                              {row.mobilePlatform}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {count(row.clicks)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {price(row.cpc)}
                        </TableCell>
                        <TableCell className="pr-4 text-right tabular-nums">
                          {decimal.format(row.conversions)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="min-w-0 gap-0 py-0">
              <CardHeader className="px-4 py-4">
                <CardTitle className="text-base">Возраст и доход</CardTitle>
                <CardDescription>
                  Самые дорогие сегменты сверху.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Сегмент</TableHead>
                      <TableHead className="text-right">Клики</TableHead>
                      <TableHead className="text-right">CPC</TableHead>
                      <TableHead className="pr-4 text-right">Конв.</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {direct.demographics.length === 0 && (
                      <EmptyRow colSpan={4} text="Нет данных" />
                    )}
                    {direct.demographics.slice(0, 12).map((row) => (
                      <TableRow
                        key={`${row.gender}-${row.age}-${row.incomeGrade}`}
                      >
                        <TableCell className="pl-4 font-medium">
                          {AGE_LABELS[row.age] ?? row.age}
                          <span className="text-muted-foreground block text-xs">
                            {GENDER_LABELS[row.gender] ?? row.gender} ·{" "}
                            {INCOME_LABELS[row.incomeGrade] ?? row.incomeGrade}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {count(row.clicks)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {price(row.cpc)}
                        </TableCell>
                        <TableCell className="pr-4 text-right tabular-nums">
                          {decimal.format(row.conversions)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="min-w-0 gap-0 py-0">
              <CardHeader className="px-4 py-4">
                <CardTitle className="text-base">Регионы</CardTitle>
                <CardDescription>География показов по расходу.</CardDescription>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Регион</TableHead>
                      <TableHead className="text-right">Расход</TableHead>
                      <TableHead className="text-right">Клики</TableHead>
                      <TableHead className="pr-4 text-right">Конв.</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {direct.regions.length === 0 && (
                      <EmptyRow colSpan={4} text="Нет данных" />
                    )}
                    {direct.regions.slice(0, 12).map((row) => (
                      <TableRow key={row.locationName}>
                        <TableCell className="pl-4 font-medium whitespace-normal">
                          {row.locationName}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {money.format(row.cost)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {count(row.clicks)}
                        </TableCell>
                        <TableCell className="pr-4 text-right tabular-nums">
                          {decimal.format(row.conversions)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </Section>

        <Section
          id="cohorts"
          title="8. Когорты и повторные покупки"
          description="Когорта — месяц первой оплаты клиента. «Повторные 30/90 дней» показывают деньги после первой покупки. Свежие когорты ещё не успели набрать 30 или 90 дней, поэтому сравнивайте их осторожно."
        >
          <TableShell>
            <TableHeader>
              <TableRow>
                <TableHead>Когорта</TableHead>
                <TableHead>Источник</TableHead>
                <TableHead className="text-right">Покупатели</TableHead>
                <TableHead className="text-right">Первая выручка</TableHead>
                <TableHead className="text-right">Выручка 7 дн.</TableHead>
                <TableHead className="text-right">Повторные 30 дн.</TableHead>
                <TableHead className="text-right">Повторные 90 дн.</TableHead>
                <TableHead className="text-right">LTV 30 дн.</TableHead>
                <TableHead className="text-right">LTV 90 дн.</TableHead>
                <TableHead className="text-right">Вся выручка</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.cohorts.length === 0 && (
                <EmptyRow
                  colSpan={10}
                  text="За период нет первых покупателей из рекламы"
                />
              )}
              {report.cohorts.map((row) => (
                <TableRow key={`${row.month}-${row.key}`}>
                  <TableCell className="font-medium whitespace-nowrap">
                    {row.month}
                  </TableCell>
                  <TableCell className="min-w-[220px] whitespace-normal">
                    {row.campaignId ? (
                      <Link
                        href={`/crm/campaigns/${row.campaignId}`}
                        className="font-medium hover:underline"
                      >
                        {row.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{row.name}</span>
                    )}
                    <div className="mt-1">
                      <Badge variant="outline" size="sm">
                        {channelLabel(row.channel)}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.buyers}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rubles.format(row.firstRevenue)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rubles.format(row.revenue7)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rubles.format(row.repeat30)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rubles.format(row.repeat90)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.ltv30 == null ? "—" : rubles.format(row.ltv30)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {row.ltv90 == null ? "—" : rubles.format(row.ltv90)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {rubles.format(row.totalRevenue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableShell>
        </Section>

        <Section
          id="campaigns"
          title="9. Финансы по кампаниям"
          description="Детальный финансовый срез по каждой CRM-кампании и неразмеченным UTM-меткам. Это управленческий отчёт: вся выручка клиента, включая повторные покупки, относится к источнику первого привлечения."
        >
          <TableShell>
            <TableHeader>
              <TableRow>
                <TableHead>Кампания / метка</TableHead>
                <TableHead className="text-right">Расход</TableHead>
                <TableHead className="text-right">Лиды</TableHead>
                <TableHead className="text-right">Покупатели</TableHead>
                <TableHead className="text-right">CAC</TableHead>
                <TableHead className="text-right">Выручка</TableHead>
                <TableHead className="text-right">ROI</TableHead>
                <TableHead className="text-right">Затраты</TableHead>
                <TableHead className="text-right">Прибыль</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.rows.filter((row) => row.source.kind !== "none")
                .length === 0 && (
                <EmptyRow colSpan={9} text="Нет рекламных кампаний за период" />
              )}
              {report.rows
                .filter((row) => row.source.kind !== "none")
                .sort((a, b) => b.spend - a.spend || b.revenue - a.revenue)
                .map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="min-w-[240px] max-w-[380px] whitespace-normal">
                      {row.source.campaignId ? (
                        <Link
                          href={`/crm/campaigns/${row.source.campaignId}`}
                          className="font-medium hover:underline"
                        >
                          {sourceLabel(row.source)}
                        </Link>
                      ) : (
                        <span className="font-medium">
                          {sourceLabel(row.source)}
                        </span>
                      )}
                      {row.source.channel && (
                        <div className="mt-1">
                          <Badge variant="outline" size="sm">
                            {channelLabel(row.source.channel)}
                          </Badge>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {rubles.format(row.spend)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.leads}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.buyers}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {costPer(row.spend, row.buyers)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {rubles.format(row.revenue)}
                    </TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${paybackTone(row.revenue, row.spend)}`}
                    >
                      {payback(row.revenue, row.spend)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {rubles.format(row.costs)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-medium tabular-nums ${profitTone(row.profit)}`}
                    >
                      {rubles.format(row.profit)}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </TableShell>
        </Section>
      </div>
    </>
  );
}
