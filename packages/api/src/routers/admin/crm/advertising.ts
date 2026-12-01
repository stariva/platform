import {
  adCampaignDirectIds,
  type Database,
  metrikaGoals,
  type SQL,
  sql,
} from "@stariva/db";
import { z } from "zod";

import { adminProcedure } from "../../../orpc";
import {
  type AdTotals,
  addAdTotals,
  assignDirectConversions,
  buildAdvertisingAlerts,
  buildAdvertisingDaily,
  buildCohorts,
  directDerived,
  emptyAdTotals,
  isAdSource,
  profitOf,
} from "./advertising-model";
import { costEntries } from "./economics";
import {
  buildReport,
  type Client,
  type Deal,
  hasReportData,
  type ReportRow,
} from "./model";
import { loadWork, periodOf } from "./orders";
import { byId, daySchema, rubles, sourceView } from "./shape";

type Rows<T> = { rows: T[] };
type RawRow = Record<string, unknown>;

const num = (value: unknown) => Number(value ?? 0);
const str = (value: unknown) =>
  value == null || value === "" ? null : String(value);

type SqlExecutor = { execute: (query: SQL) => Promise<unknown> };

async function rowsOf<T>(db: SqlExecutor, query: SQL): Promise<T[]> {
  const result = (await db.execute(query)) as Rows<T>;
  return result.rows;
}

let goalKeysCache: { at: number; keys: string[] } | null = null;

/**
 * Цели, которые синхронизация просит у Директа. Список берём из маленькой
 * таблицы целей Метрики: искать ключи JSON по сотням тысяч строк статистики
 * перед каждым отчётом слишком дорого. Берём все известные цели, а не только
 * первые десять: обращение к отсутствующему ключу почти бесплатно, зато отчёт
 * не сломается при смене набора целей выгрузки. `all` — формат строк,
 * записанных до появления разбивки по целям.
 */
async function loadGoalKeys(db: Database) {
  if (goalKeysCache && Date.now() - goalKeysCache.at < 60 * 60_000) {
    return goalKeysCache.keys;
  }
  const goals = await db
    .select({ id: metrikaGoals.id, type: metrikaGoals.type })
    .from(metrikaGoals);
  const keys = goals.map((goal) => String(goal.id));
  keys.push("all");
  goalKeysCache = { at: Date.now(), keys };
  return keys;
}

/** Сумма значений JSON-объекта целей по ключам, которые запрашивала выгрузка. */
function goalSum(column: SQL, keys: string[]) {
  if (keys.length === 0) return sql`0::float8`;
  return sql`(case when ${column} is null then 0 else (${sql.join(
    keys.map((key) => sql`coalesce((${column} ->> ${key})::numeric, 0)`),
    sql` + `,
  )}) end)::float8`;
}

type DirectData = {
  campaigns: RawRow[];
  daily: RawRow[];
  placements: RawRow[];
  ads: RawRow[];
  devices: RawRow[];
  regions: RawRow[];
  demographics: RawRow[];
  queries: RawRow[];
};

const directCache = new Map<string, { at: number; data: DirectData }>();

const costDesc = (a: RawRow, b: RawRow) => num(b.cost) - num(a.cost);
const topByCost = (rows: RawRow[], limit: number) =>
  rows.sort(costDesc).slice(0, limit);

/**
 * GROUPING SETS собирает все срезы за один проход по очень широкой таблице.
 * По умолчанию Postgres считает хэш регионов слишком большим и сортирует
 * сотни тысяч строк на диске; небольшой локальный work_mem оставляет агрегацию
 * в памяти. neon-http не умеет интерактивные транзакции — там просто выполняем
 * запрос как раньше, а TCP-драйвер получает быстрый план.
 */
async function rowsWithWorkMem<T>(db: Database, query: SQL): Promise<T[]> {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`set local work_mem = '32MB'`);
      return await rowsOf<T>(tx, query);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("No transactions support")
    ) {
      return rowsOf<T>(db, query);
    }
    throw error;
  }
}

/**
 * Срезы Директа одним проходом через GROUPING SETS. Флаги grouping() показывают,
 * к какому срезу относится строка. Конверсии не тянем из JSON в основной
 * агрегации: их обычно единицы, поэтому они читаются через частичный индекс
 * отдельным крошечным запросом и раскладываются по готовым срезам в JS.
 */
async function loadDirect(
  db: Database,
  input: { from?: string; to?: string },
): Promise<DirectData> {
  const cacheKey = `${input.from ?? ""}|${input.to ?? ""}`;
  const cached = directCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.data;

  const statsDates = [
    input.from ? sql`and s.date >= ${input.from}` : sql``,
    input.to ? sql`and s.date <= ${input.to}` : sql``,
  ];
  const queryDates = [
    input.from ? sql`and q.date >= ${input.from}` : sql``,
    input.to ? sql`and q.date <= ${input.to}` : sql``,
  ];

  const goalKeys = await loadGoalKeys(db);
  const statsQuery = sql`
    select
      grouping(s.campaign_id) as g_campaign,
      grouping(s.date) as g_date,
      grouping(s.ad_network_type) as g_network,
      grouping(s.ad_group_id) as g_ad,
      grouping(s.device) as g_device,
      grouping(s.location_name) as g_region,
      grouping(s.gender) as g_gender,
      s.campaign_id,
      s.date::text as date,
      s.ad_network_type,
      s.placement,
      s.external_network_name,
      s.ad_group_id,
      s.ad_id,
      s.ad_format,
      s.device,
      s.mobile_platform,
      s.location_name,
      s.gender,
      s.age,
      s.income_grade,
      max(s.campaign_name) as campaign_name,
      max(s.ad_group_name) as ad_group_name,
      sum(impressions)::float8 as impressions,
      sum(clicks)::float8 as clicks,
      sum(cost)::float8 as cost,
      0::float8 as conversions,
      sum(coalesce(sessions, 0))::float8 as sessions,
      sum(coalesce(bounces, 0))::float8 as bounces
    from direct_stats s
    where true ${sql.join(statsDates, sql` `)}
    group by grouping sets (
      (s.campaign_id),
      (s.date),
      (s.ad_network_type, s.placement, s.external_network_name),
      (s.campaign_id, s.ad_group_id, s.ad_id, s.ad_format),
      (s.device, s.mobile_platform),
      (s.location_name),
      (s.gender, s.age, s.income_grade)
    )`;

  const [statsRows, conversionRows, queryRows] = await Promise.all([
    rowsWithWorkMem<RawRow>(db, statsQuery),
    rowsOf<RawRow>(
      db,
      sql`
        select
          s.date::text as date,
          s.campaign_id,
          s.ad_network_type,
          s.placement,
          s.external_network_name,
          s.ad_group_id,
          s.ad_id,
          s.ad_format,
          s.device,
          s.mobile_platform,
          s.location_name,
          s.gender,
          s.age,
          s.income_grade,
          s.conversions
        from direct_stats s
        where true ${sql.join(statsDates, sql` `)}
          and s.conversions is not null`,
    ),
    rowsOf<RawRow>(
      db,
      sql`
        select
          q.campaign_id,
          q.query,
          max(q.campaign_name) as campaign_name,
          max(q.matched_keyword) as matched_keyword,
          max(q.criterion) as criterion,
          sum(q.impressions)::float8 as impressions,
          sum(q.clicks)::float8 as clicks,
          sum(q.cost)::float8 as cost,
          sum(${goalSum(sql`q.conversions`, goalKeys)})::float8 as conversions,
          sum(${goalSum(sql`q.revenue`, goalKeys)})::float8 as revenue
        from direct_search_queries q
        where true ${sql.join(queryDates, sql` `)}
          -- Для оптимизации семантики нужны только запросы, которые реально
          -- получали клики или тратили деньги; показные нулевые строки — шум.
          and (q.clicks > 0 or q.cost > 0)
        group by q.campaign_id, q.query`,
    ),
  ]);

  const campaigns: RawRow[] = [];
  const daily: RawRow[] = [];
  const placements: RawRow[] = [];
  const ads: RawRow[] = [];
  const devices: RawRow[] = [];
  const regions: RawRow[] = [];
  const demographics: RawRow[] = [];

  for (const row of statsRows) {
    if (num(row.g_ad) === 0) {
      ads.push({
        ...row,
        ad_id: row.ad_id ?? "",
        ad_format: row.ad_format ?? "",
      });
    } else if (num(row.g_campaign) === 0) {
      campaigns.push(row);
    } else if (num(row.g_date) === 0) {
      daily.push(row);
    } else if (num(row.g_network) === 0) {
      placements.push({
        ...row,
        network: row.ad_network_type ?? "unknown",
        placement: row.placement ?? "",
        external_network_name: row.external_network_name ?? "",
      });
    } else if (num(row.g_device) === 0) {
      devices.push({
        ...row,
        device: row.device ?? "unknown",
        mobile_platform: row.mobile_platform ?? "",
      });
    } else if (num(row.g_region) === 0) {
      regions.push({
        ...row,
        location_name: row.location_name ?? "Неизвестно",
      });
    } else if (num(row.g_gender) === 0) {
      demographics.push({
        ...row,
        gender: row.gender ?? "UNKNOWN",
        age: row.age ?? "UNKNOWN",
        income_grade: row.income_grade ?? "UNKNOWN",
      });
    }
  }

  assignDirectConversions(
    { campaigns, daily, placements, ads, devices, regions, demographics },
    conversionRows,
    goalKeys,
  );

  const shaped: DirectData = {
    campaigns: campaigns.sort(costDesc),
    daily: daily.sort((a, b) => String(a.date).localeCompare(String(b.date))),
    placements: topByCost(placements, 60),
    ads: topByCost(ads, 80),
    devices: topByCost(devices, 30),
    regions: topByCost(regions, 20),
    demographics: topByCost(demographics, 30),
    queries: topByCost(
      queryRows.map((row) => ({ ...row, query: row.query ?? "—" })),
      80,
    ),
  };
  directCache.set(cacheKey, { at: Date.now(), data: shaped });
  return shaped;
}
function metric(row: Record<string, unknown>) {
  const base = {
    impressions: num(row.impressions),
    clicks: num(row.clicks),
    cost: num(row.cost),
    conversions: num(row.conversions),
    sessions: num(row.sessions),
    bounces: num(row.bounces),
  };
  return { ...base, ...directDerived(base) };
}

function totalsView(row: AdTotals) {
  return {
    spend: rubles(row.spend),
    leads: row.leads,
    buyers: row.buyers,
    paidDeals: row.paidDeals,
    revenue: rubles(row.revenue),
    costs: rubles(row.costs),
    profit: rubles(profitOf(row)),
    costPerBuyer: row.buyers > 0 ? rubles(row.spend / row.buyers) : null,
    payback: row.spend > 0 ? row.revenue / row.spend : null,
  };
}

function sourceOfClient(
  client: Client,
  campaigns: Map<string, { id: string; name: string; channel: string }>,
) {
  if (client.source.kind === "campaign") {
    const campaign = campaigns.get(client.source.campaignId);
    return {
      key: `c:${client.source.campaignId}`,
      campaignId: client.source.campaignId,
      name: campaign?.name ?? "Кампания удалена",
      channel: campaign?.channel ?? "other",
    };
  }
  if (client.source.kind === "utm") {
    return {
      key: `u:${client.source.utmSource}|${client.source.utmCampaign ?? ""}`,
      campaignId: null,
      name: [client.source.utmSource, client.source.utmCampaign]
        .filter(Boolean)
        .join(" / "),
      channel: "untracked",
    };
  }
  return {
    key: "none",
    campaignId: null,
    name: "Не с рекламы",
    channel: "none",
  };
}

function channelOf(
  row: ReportRow,
  campaigns: Map<string, { channel: string }>,
) {
  if (row.source.kind === "campaign") {
    return campaigns.get(row.source.campaignId)?.channel ?? "other";
  }
  return row.source.kind === "utm" ? "untracked" : "none";
}

/**
 * Все рекламные отчёты за период: каналы, динамика, воронка Директа, запросы,
 * площадки, объявления, аудитории, когорты и сигналы контроля бюджета.
 * Деньги в ответе — рубли; внутри CRM они считаются в копейках.
 *
 * @example client.admin.crm.advertising({ from: "2026-11-01", to: "2026-11-30" })
 */
export const advertising = adminProcedure
  .input(
    z.object({
      from: daySchema.optional(),
      to: daySchema.optional(),
    }),
  )
  .handler(async ({ context, input }) => {
    const [work, directLinks, direct] = await Promise.all([
      loadWork(context.db),
      context.db.select().from(adCampaignDirectIds),
      loadDirect(context.db, input),
    ]);
    const period = periodOf(input);
    const campaignsById = byId(work.campaigns);
    const ordersByDeal = new Map(
      work.orders.map((order) => [`${order.kind}:${order.id}`, order]),
    );
    const costsOf = (deal: Deal) => {
      const order = ordersByDeal.get(`${deal.kind}:${deal.id}`);
      return order ? costEntries(order, work.rates) : [];
    };
    const rows = buildReport(
      work.clients,
      work.expenses,
      work.campaigns.map((campaign) => campaign.id),
      period,
      costsOf,
    ).filter(hasReportData);

    const rowsByKey = new Map(rows.map((row) => [row.key, row]));
    const total = emptyAdTotals();
    const adsTotal = emptyAdTotals();
    const channelTotals = new Map<string, AdTotals>();
    for (const row of rows) {
      addAdTotals(total, row);
      if (!isAdSource(row)) continue;
      addAdTotals(adsTotal, row);
      const channel = channelOf(row, campaignsById);
      const entry = channelTotals.get(channel) ?? emptyAdTotals();
      addAdTotals(entry, row);
      channelTotals.set(channel, entry);
    }

    const directToCrm = new Map<number, string>();
    for (const campaign of work.campaigns) {
      if (campaign.directCampaignId) {
        directToCrm.set(campaign.directCampaignId, campaign.id);
      }
    }
    for (const link of directLinks) {
      directToCrm.set(link.directCampaignId, link.campaignId);
    }

    const directCampaignRows = direct.campaigns.map((row) => {
      const values = metric(row);
      const directId = num(row.campaign_id);
      const crmCampaignId = directToCrm.get(directId) ?? null;
      const crmRow = crmCampaignId
        ? rowsByKey.get(`c:${crmCampaignId}`)
        : undefined;
      const crmCampaign = crmCampaignId
        ? campaignsById.get(crmCampaignId)
        : undefined;
      return {
        directCampaignId: String(directId),
        crmCampaignId,
        name:
          str(row.campaign_name) ?? crmCampaign?.name ?? `Кампания ${directId}`,
        crmName: crmCampaign?.name ?? null,
        ...values,
        crmBuyers: crmRow?.buyers ?? 0,
        crmRevenue: rubles(crmRow?.revenue ?? 0),
        crmProfit: crmRow ? rubles(profitOf(crmRow)) : null,
        crmPayback:
          crmRow && crmRow.spend > 0 ? crmRow.revenue / crmRow.spend : null,
      };
    });

    // Несколько Direct ID могут быть разными техкампаниями одной CRM-кампании.
    // Трафик суммируем, а деньги CRM берём один раз — иначе выручка и покупатели
    // дублировались бы на каждом ID и воронка завышала результат.
    const linkedDirect = new Map<string, (typeof directCampaignRows)[number]>();
    const directCampaigns: typeof directCampaignRows = [];
    for (const row of directCampaignRows) {
      if (!row.crmCampaignId) {
        directCampaigns.push(row);
        continue;
      }
      const existing = linkedDirect.get(row.crmCampaignId);
      if (!existing) {
        linkedDirect.set(row.crmCampaignId, row);
        directCampaigns.push(row);
        continue;
      }
      existing.directCampaignId = `${existing.directCampaignId}, ${row.directCampaignId}`;
      existing.name = existing.crmName ?? existing.name;
      existing.impressions += row.impressions;
      existing.clicks += row.clicks;
      existing.cost += row.cost;
      existing.conversions += row.conversions;
      existing.sessions += row.sessions;
      existing.bounces += row.bounces;
      Object.assign(existing, directDerived(existing));
    }
    directCampaigns.sort((a, b) => b.cost - a.cost);

    const directDailyInput = direct.daily.map((row) => ({
      date: String(row.date),
      cost: Math.round(num(row.cost) * 100),
      clicks: num(row.clicks),
      impressions: num(row.impressions),
    }));
    const daily = buildAdvertisingDaily(
      work.clients,
      work.expenses,
      period,
      costsOf,
      directDailyInput,
    ).map((row) => ({
      ...row,
      spend: rubles(row.spend),
      revenue: rubles(row.revenue),
      costs: rubles(row.costs),
      profit: rubles(row.profit),
      directCost: rubles(row.directCost),
    }));

    const queries = direct.queries.map((row) => {
      const values = {
        impressions: num(row.impressions),
        clicks: num(row.clicks),
        cost: num(row.cost),
        conversions: num(row.conversions),
        sessions: 0,
        bounces: 0,
      };
      return {
        directCampaignId:
          row.campaign_id == null ? null : String(num(row.campaign_id)),
        query: str(row.query) ?? "—",
        campaignName: str(row.campaign_name),
        matchedKeyword: str(row.matched_keyword),
        criterion: str(row.criterion),
        ...values,
        ...directDerived(values),
        revenue: num(row.revenue),
        needsNegative: values.cost >= 100 && values.conversions === 0,
      };
    });

    const placements = direct.placements.map((row) => ({
      network: str(row.network) ?? "unknown",
      placement: str(row.placement),
      externalNetworkName: str(row.external_network_name),
      ...metric(row),
    }));
    const directAds = direct.ads.map((row) => ({
      directCampaignId: String(num(row.campaign_id)),
      campaignName: str(row.campaign_name),
      adGroupId: row.ad_group_id == null ? null : String(num(row.ad_group_id)),
      adGroupName: str(row.ad_group_name),
      adId: str(row.ad_id),
      adFormat: str(row.ad_format),
      ...metric(row),
    }));
    const devices = direct.devices.map((row) => ({
      device: str(row.device) ?? "unknown",
      mobilePlatform: str(row.mobile_platform),
      ...metric(row),
    }));
    const regions = direct.regions.map((row) => ({
      locationName: str(row.location_name) ?? "Неизвестно",
      ...metric(row),
    }));
    const demographics = direct.demographics.map((row) => ({
      gender: str(row.gender) ?? "UNKNOWN",
      age: str(row.age) ?? "UNKNOWN",
      incomeGrade: str(row.income_grade) ?? "UNKNOWN",
      ...metric(row),
    }));

    const cohorts = buildCohorts(work.clients, period, (client) =>
      sourceOfClient(client, campaignsById),
    ).map((row) => ({
      ...row,
      firstRevenue: rubles(row.firstRevenue),
      revenue7: rubles(row.revenue7),
      revenue30: rubles(row.revenue30),
      revenue90: rubles(row.revenue90),
      repeat30: rubles(row.repeat30),
      repeat90: rubles(row.repeat90),
      totalRevenue: rubles(row.totalRevenue),
      ltv30: row.buyers > 0 ? rubles(row.revenue30 / row.buyers) : null,
      ltv90: row.buyers > 0 ? rubles(row.revenue90 / row.buyers) : null,
    }));

    const alertRows = rows.map((row) => ({
      ...row,
      spend: rubles(row.spend),
      revenue: rubles(row.revenue),
      costs: rubles(row.costs),
    }));
    const alerts = buildAdvertisingAlerts({
      rows: alertRows,
      campaigns: work.campaigns,
      directCampaigns: directCampaigns.map((row) => ({
        crmCampaignId: row.crmCampaignId,
        name: row.name,
        cost: row.cost,
        conversions: row.conversions,
        crmBuyers: row.crmBuyers,
      })),
      totals: { ...adsTotal, spend: rubles(adsTotal.spend) },
    });

    const directTotals = directCampaigns.reduce(
      (sum, row) => ({
        impressions: sum.impressions + row.impressions,
        clicks: sum.clicks + row.clicks,
        cost: sum.cost + row.cost,
        conversions: sum.conversions + row.conversions,
        sessions: sum.sessions + row.sessions,
        bounces: sum.bounces + row.bounces,
      }),
      {
        impressions: 0,
        clicks: 0,
        cost: 0,
        conversions: 0,
        sessions: 0,
        bounces: 0,
      },
    );

    return {
      totals: totalsView(adsTotal),
      allTotals: totalsView(total),
      channels: [...channelTotals.entries()]
        .map(([channel, row]) => ({ channel, ...totalsView(row) }))
        .sort((a, b) => b.spend - a.spend || b.revenue - a.revenue),
      rows: rows.map((row) => ({
        ...totalsView(row),
        key: row.key,
        source: sourceView(row.source, campaignsById),
      })),
      daily,
      direct: {
        totals: { ...directTotals, ...directDerived(directTotals) },
        campaigns: directCampaigns,
        queries,
        placements,
        ads: directAds,
        devices,
        regions,
        demographics,
      },
      cohorts,
      alerts,
    };
  });
