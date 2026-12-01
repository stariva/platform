import type { Client, Deal, Expense, Period, ReportRow } from "./model";
import { toMoscowDay, within } from "./model";

export interface AdTotals {
  spend: number;
  leads: number;
  buyers: number;
  paidDeals: number;
  revenue: number;
  costs: number;
}

export const emptyAdTotals = (): AdTotals => ({
  spend: 0,
  leads: 0,
  buyers: 0,
  paidDeals: 0,
  revenue: 0,
  costs: 0,
});

export const addAdTotals = (target: AdTotals, row: AdTotals) => {
  target.spend += row.spend;
  target.leads += row.leads;
  target.buyers += row.buyers;
  target.paidDeals += row.paidDeals;
  target.revenue += row.revenue;
  target.costs += row.costs;
};

export const profitOf = (row: Pick<AdTotals, "revenue" | "costs" | "spend">) =>
  row.revenue - row.costs - row.spend;

/** Источник относится к рекламе: кампания или UTM-метка, ещё не заведённая кампанией. */
export const isAdSource = (row: Pick<ReportRow, "source">) =>
  row.source.kind !== "none";

export interface DirectValues {
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  sessions: number;
  bounces: number;
}

/** Производные показатели Директа; проценты — в процентах, цены — в рублях. */
export function directDerived(row: DirectValues) {
  return {
    ctr: row.impressions > 0 ? (row.clicks / row.impressions) * 100 : null,
    cpc: row.clicks > 0 ? row.cost / row.clicks : null,
    conversionCost: row.conversions > 0 ? row.cost / row.conversions : null,
    bounceRate: row.sessions > 0 ? (row.bounces / row.sessions) * 100 : null,
    clickRate:
      row.impressions > 0 ? (row.clicks / row.impressions) * 100 : null,
  };
}

export interface AdvertisingDay extends AdTotals {
  date: string;
  profit: number;
  directCost: number;
  directClicks: number;
  directImpressions: number;
}

const dayMs = 24 * 60 * 60 * 1000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Все дни диапазона по UTC-суткам; для пустых границ — по данным. */
export function daysInPeriod(
  period: Period,
  fallbackFrom: Date,
  fallbackTo: Date,
) {
  const firstDay = toMoscowDay(period.from ?? fallbackFrom);
  const endTime = period.to ? period.to.getTime() - 1 : fallbackTo.getTime();
  const lastDay = toMoscowDay(new Date(endTime));
  const days: string[] = [];
  for (
    let time = Date.parse(`${firstDay}T00:00:00Z`);
    time <= Date.parse(`${lastDay}T00:00:00Z`);
    time += dayMs
  ) {
    days.push(isoDay(time));
  }
  return days;
}

/**
 * Рекламная динамика по дням: расходы по дате расхода, деньги — по датам оплат,
 * лиды и покупатели — по первому обращению и первой оплате клиента.
 */
export function buildAdvertisingDaily(
  clients: Client[],
  expenses: Expense[],
  period: Period,
  costsOf: (deal: Deal) => { at: Date; amount: number }[] = () => [],
  direct: {
    date: string;
    cost: number;
    clicks: number;
    impressions: number;
  }[] = [],
): AdvertisingDay[] {
  const relevant = clients.filter((client) => client.source.kind !== "none");
  const times = [
    ...expenses.map((expense) => new Date(`${expense.spentOn}T12:00:00+03:00`)),
    ...relevant.flatMap((client) => [
      client.firstSeenAt,
      ...(client.firstPaidAt ? [client.firstPaidAt] : []),
      ...client.deals.flatMap((deal) =>
        deal.payments.map((payment) => payment.at),
      ),
    ]),
  ];
  const fallbackFrom = times.reduce(
    (min, at) => (at < min ? at : min),
    new Date(),
  );
  const fallbackTo = times.reduce(
    (max, at) => (at > max ? at : max),
    new Date(0),
  );
  const rows = new Map<string, AdvertisingDay>();
  const row = (date: string) => {
    let entry = rows.get(date);
    if (!entry) {
      entry = {
        date,
        ...emptyAdTotals(),
        profit: 0,
        directCost: 0,
        directClicks: 0,
        directImpressions: 0,
      };
      rows.set(date, entry);
    }
    return entry;
  };
  for (const date of daysInPeriod(period, fallbackFrom, fallbackTo)) row(date);

  for (const expense of expenses) {
    const at = new Date(`${expense.spentOn}T12:00:00+03:00`);
    if (within(at, period)) row(expense.spentOn).spend += expense.amount;
  }
  for (const directDay of direct)
    row(directDay.date).directCost += directDay.cost;
  for (const directDay of direct)
    row(directDay.date).directClicks += directDay.clicks;
  for (const directDay of direct) {
    row(directDay.date).directImpressions += directDay.impressions;
  }

  for (const client of relevant) {
    if (within(client.firstSeenAt, period))
      row(toMoscowDay(client.firstSeenAt)).leads += 1;
    if (client.firstPaidAt && within(client.firstPaidAt, period)) {
      row(toMoscowDay(client.firstPaidAt)).buyers += 1;
    }
    for (const deal of client.deals) {
      const first = deal.payments.reduce<Date | null>(
        (min, payment) => (!min || payment.at < min ? payment.at : min),
        null,
      );
      if (first && within(first, period))
        row(toMoscowDay(first)).paidDeals += 1;
      for (const payment of deal.payments) {
        if (within(payment.at, period)) {
          row(toMoscowDay(payment.at)).revenue += payment.amount;
        }
      }
      for (const cost of costsOf(deal)) {
        if (within(cost.at, period))
          row(toMoscowDay(cost.at)).costs += cost.amount;
      }
    }
  }

  return [...rows.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((entry) => ({ ...entry, profit: profitOf(entry) }));
}

export interface CohortSource {
  key: string;
  campaignId: string | null;
  name: string;
  channel: string;
}

export interface CohortRow extends CohortSource {
  month: string;
  buyers: number;
  firstRevenue: number;
  revenue7: number;
  revenue30: number;
  revenue90: number;
  repeat30: number;
  repeat90: number;
  totalRevenue: number;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Когорты первых покупателей рекламы. Первая выручка — деньги первых суток
 * после первой оплаты; повторная — всё после первых суток до 30/90 дней.
 */
export function buildCohorts(
  clients: Client[],
  period: Period,
  sourceOf: (client: Client) => CohortSource,
): CohortRow[] {
  const rows = new Map<string, CohortRow>();
  for (const client of clients) {
    if (client.source.kind === "none" || !client.firstPaidAt) continue;
    if (!within(client.firstPaidAt, period)) continue;
    const source = sourceOf(client);
    const month = toMoscowDay(client.firstPaidAt).slice(0, 7);
    const key = `${month}|${source.key}`;
    let row = rows.get(key);
    if (!row) {
      row = {
        ...source,
        month,
        buyers: 0,
        firstRevenue: 0,
        revenue7: 0,
        revenue30: 0,
        revenue90: 0,
        repeat30: 0,
        repeat90: 0,
        totalRevenue: 0,
      };
      rows.set(key, row);
    }
    row.buyers += 1;
    const start = client.firstPaidAt.getTime();
    const payments = client.deals.flatMap((deal) => deal.payments);
    const firstRevenue = payments
      .filter((payment) => payment.at.getTime() < start + DAY)
      .reduce((sum, payment) => sum + payment.amount, 0);
    const revenueWithin = (days: number) =>
      payments
        .filter((payment) => payment.at.getTime() < start + days * DAY)
        .reduce((sum, payment) => sum + payment.amount, 0);
    row.firstRevenue += firstRevenue;
    row.revenue7 += revenueWithin(7);
    row.revenue30 += revenueWithin(30);
    row.revenue90 += revenueWithin(90);
    row.totalRevenue += payments.reduce(
      (sum, payment) => sum + payment.amount,
      0,
    );
  }
  return [...rows.values()]
    .map((row) => ({
      ...row,
      repeat30: Math.max(0, row.revenue30 - row.firstRevenue),
      repeat90: Math.max(0, row.revenue90 - row.firstRevenue),
    }))
    .sort(
      (a, b) => b.month.localeCompare(a.month) || b.revenue90 - a.revenue90,
    );
}

type DirectMetricRow = Record<string, unknown> & { conversions?: unknown };

export interface DirectConversionSlices {
  campaigns: DirectMetricRow[];
  daily: DirectMetricRow[];
  placements: DirectMetricRow[];
  ads: DirectMetricRow[];
  devices: DirectMetricRow[];
  regions: DirectMetricRow[];
  demographics: DirectMetricRow[];
}

const directNumber = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Сумма значений JSON-объекта Директа по известным ключам целей Метрики. */
export function directGoalValue(value: unknown, goalKeys: string[]) {
  if (!value || typeof value !== "object") return 0;
  const values = value as Record<string, unknown>;
  return goalKeys.reduce((sum, key) => sum + directNumber(values[key]), 0);
}

const dimensionKey = (parts: unknown[]) =>
  JSON.stringify(parts.map((part) => part ?? null));
const addConversion = (
  index: Map<string, DirectMetricRow>,
  key: string,
  value: number,
) => {
  const row = index.get(key);
  if (row) row.conversions = directNumber(row.conversions) + value;
};

/**
 * Конверсии в выгрузке очень редкие, поэтому отчёт не вытаскивает JSON целей
 * из каждой из сотен тысяч строк в Postgres. Сначала агрегируются дешёвые
 * числовые метрики, а затем несколько строк с conversions раскладываются по
 * уже собранным срезам с теми же ключами измерений.
 */
export function assignDirectConversions(
  slices: DirectConversionSlices,
  conversionRows: DirectMetricRow[],
  goalKeys: string[],
) {
  const indexes = [
    {
      rows: slices.campaigns,
      key: (row: DirectMetricRow) => dimensionKey([row.campaign_id]),
    },
    {
      rows: slices.daily,
      key: (row: DirectMetricRow) => dimensionKey([row.date]),
    },
    {
      rows: slices.placements,
      key: (row: DirectMetricRow) =>
        dimensionKey([
          row.ad_network_type ?? "unknown",
          row.placement ?? "",
          row.external_network_name ?? "",
        ]),
    },
    {
      rows: slices.ads,
      key: (row: DirectMetricRow) =>
        dimensionKey([
          row.campaign_id,
          row.ad_group_id,
          row.ad_id ?? "",
          row.ad_format ?? "",
        ]),
    },
    {
      rows: slices.devices,
      key: (row: DirectMetricRow) =>
        dimensionKey([row.device ?? "unknown", row.mobile_platform ?? ""]),
    },
    {
      rows: slices.regions,
      key: (row: DirectMetricRow) =>
        dimensionKey([row.location_name ?? "Неизвестно"]),
    },
    {
      rows: slices.demographics,
      key: (row: DirectMetricRow) =>
        dimensionKey([
          row.gender ?? "UNKNOWN",
          row.age ?? "UNKNOWN",
          row.income_grade ?? "UNKNOWN",
        ]),
    },
  ].map(({ rows, key }) => ({
    key,
    index: new Map(rows.map((row) => [key(row), row])),
  }));

  for (const conversionRow of conversionRows) {
    const value = directGoalValue(conversionRow.conversions, goalKeys);
    if (value === 0) continue;
    for (const { index, key } of indexes) {
      addConversion(index, key(conversionRow), value);
    }
  }
}

export type AlertTone = "destructive" | "warning" | "info" | "success";

export interface AdvertisingAlert {
  tone: AlertTone;
  title: string;
  detail: string;
  href?: string;
}

export function buildAdvertisingAlerts(input: {
  rows: ReportRow[];
  campaigns: { id: string; name: string; archived: boolean }[];
  directCampaigns: {
    crmCampaignId: string | null;
    name: string;
    cost: number;
    conversions: number;
    crmBuyers: number;
  }[];
  totals: AdTotals;
}): AdvertisingAlert[] {
  const alerts: AdvertisingAlert[] = [];
  const campaignNames = new Map(
    input.campaigns.map((campaign) => [campaign.id, campaign.name]),
  );
  for (const row of input.rows) {
    if (row.source.kind !== "campaign") continue;
    if (row.spend >= 1000 && row.buyers === 0) {
      alerts.push({
        tone: "destructive",
        title: "Расход без новых покупателей",
        detail: `${campaignNames.get(row.source.campaignId) ?? "Кампания"}: потрачено ${Math.round(row.spend)} ₽, покупателей за период нет.`,
        href: `/crm/campaigns/${row.source.campaignId}`,
      });
    }
  }
  for (const row of input.directCampaigns) {
    if (!row.crmCampaignId && row.cost > 0) {
      alerts.push({
        tone: "warning",
        title: "Кампания Директа не привязана к CRM",
        detail: `${row.name}: расход ${Math.round(row.cost)} ₽ не попадает в рекламную окупаемость.`,
        href: "/crm/campaigns",
      });
    }
    if (row.cost >= 500 && row.conversions === 0 && row.crmBuyers === 0) {
      alerts.push({
        tone: "warning",
        title: "Клики есть, результата нет",
        detail: `${row.name}: расход ${Math.round(row.cost)} ₽, конверсий Директа и покупателей CRM нет.`,
        href: row.crmCampaignId
          ? `/crm/campaigns/${row.crmCampaignId}`
          : "/crm/campaigns",
      });
    }
  }
  if (alerts.length === 0) {
    alerts.push({
      tone: "success",
      title: "Критичных проблем не видно",
      detail:
        input.totals.spend > 0
          ? "Расходы привязаны, а явных кампаний с крупным сливом бюджета за период нет."
          : "За выбранный период рекламных расходов нет.",
    });
  }
  return alerts.slice(0, 8);
}
