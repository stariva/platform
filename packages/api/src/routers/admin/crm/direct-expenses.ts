import {
  adCampaignDirectIds,
  type Database,
  metrikaGoals,
  type SQL,
  sql,
} from "@stariva/db";
import { z } from "zod";

import { adminProcedure } from "../../../orpc";
import { daySchema, rubles } from "./shape";

type Rows<T> = { rows: T[] };
type RawRow = Record<string, unknown>;

const num = (value: unknown) => Number(value ?? 0);
const str = (value: unknown) =>
  value == null || value === "" ? null : String(value);

async function rowsOf<T>(db: Pick<Database, "execute">, query: SQL) {
  const result = (await db.execute(query)) as Rows<T>;
  return result.rows;
}

/** Строка списания из ad_expenses (source='yandex_direct'). */
export interface DirectExpenseRow {
  id: string;
  spentOn: string;
  /** Копейки с НДС */
  amount: number;
  campaignId: string;
  campaignName: string;
  /** Первичная привязка кампании к Директу */
  directCampaignId: number | null;
}

/** Метрики дня по кампании Директа из direct_stats. */
export interface DirectStatRow {
  date: string;
  directCampaignId: number;
  campaignName: string | null;
  clicks: number;
  /** Рубли с НДС */
  cost: number;
}

/** Конверсии дня по одной цели из direct_stats.conversions. */
export interface DirectGoalRow {
  date: string;
  directCampaignId: number;
  goalId: string;
  count: number;
}

const statsKey = (date: string, directCampaignId: number) =>
  `${date}|${directCampaignId}`;

/**
 * Собирает строки отчёта: каждое списание + привязанные кампании Директа,
 * их клики и конверсии по целям за тот же день. Расход по целям не делится:
 * Директ отдаёт стоимость только на день кампании, поэтому «цена конверсии»
 * — это списание, поделённое на все конверсии дня.
 */
export function buildDirectExpenses(
  expenses: DirectExpenseRow[],
  links: Array<{ campaignId: string; directCampaignId: number }>,
  stats: DirectStatRow[],
  goalRows: DirectGoalRow[],
  goalNames: Map<string, string>,
) {
  const linksByCampaign = new Map<string, number[]>();
  for (const link of links) {
    const ids = linksByCampaign.get(link.campaignId) ?? [];
    ids.push(link.directCampaignId);
    linksByCampaign.set(link.campaignId, ids);
  }

  const statsByDay = new Map<string, DirectStatRow>();
  for (const row of stats) {
    statsByDay.set(statsKey(row.date, row.directCampaignId), row);
  }
  const goalsByDay = new Map<string, Map<string, number>>();
  for (const row of goalRows) {
    const key = statsKey(row.date, row.directCampaignId);
    const goals = goalsByDay.get(key) ?? new Map<string, number>();
    goals.set(row.goalId, (goals.get(row.goalId) ?? 0) + row.count);
    goalsByDay.set(key, goals);
  }

  const rows = expenses.map((expense) => {
    const directIds = [
      ...new Set([
        ...(expense.directCampaignId != null ? [expense.directCampaignId] : []),
        ...(linksByCampaign.get(expense.campaignId) ?? []),
      ]),
    ];
    let clicks = 0;
    const goalCounts = new Map<string, number>();
    const directCampaigns = directIds.map((id) => {
      const day = statsByDay.get(statsKey(expense.spentOn, id));
      clicks += day?.clicks ?? 0;
      for (const [goalId, count] of goalsByDay.get(
        statsKey(expense.spentOn, id),
      ) ?? []) {
        goalCounts.set(goalId, (goalCounts.get(goalId) ?? 0) + count);
      }
      return { id: String(id), name: day?.campaignName ?? null };
    });
    const conversions = [...goalCounts.entries()]
      .map(([goalId, count]) => ({
        goalId,
        goalName:
          goalId === "all"
            ? "Все конверсии"
            : (goalNames.get(goalId) ?? `Цель ${goalId}`),
        count,
      }))
      .sort(
        (a, b) => b.count - a.count || a.goalName.localeCompare(b.goalName),
      );
    const conversionsTotal = conversions.reduce(
      (sum, goal) => sum + goal.count,
      0,
    );
    const amount = rubles(expense.amount);
    return {
      id: expense.id,
      spentOn: expense.spentOn,
      amount,
      campaignId: expense.campaignId,
      campaignName: expense.campaignName,
      directCampaigns,
      clicks,
      conversions,
      conversionsTotal,
      costPerConversion:
        conversionsTotal > 0 ? amount / conversionsTotal : null,
    };
  });

  const totals = rows.reduce(
    (sum, row) => {
      for (const goal of row.conversions) {
        sum.goals.set(
          goal.goalId,
          (sum.goals.get(goal.goalId) ?? 0) + goal.count,
        );
      }
      return {
        amount: sum.amount + row.amount,
        clicks: sum.clicks + row.clicks,
        conversions: sum.conversions + row.conversionsTotal,
        goals: sum.goals,
      };
    },
    {
      amount: 0,
      clicks: 0,
      conversions: 0,
      goals: new Map<string, number>(),
    },
  );
  const goalTotals = [...totals.goals.entries()]
    .map(([goalId, count]) => ({
      goalId,
      goalName:
        goalId === "all"
          ? "Все конверсии"
          : (goalNames.get(goalId) ?? `Цель ${goalId}`),
      count,
    }))
    .sort((a, b) => b.count - a.count || a.goalName.localeCompare(b.goalName));

  return {
    rows,
    totals: {
      amount: totals.amount,
      clicks: totals.clicks,
      conversions: totals.conversions,
      goals: goalTotals,
      days: rows.length,
      costPerConversion:
        totals.conversions > 0 ? totals.amount / totals.conversions : null,
    },
  };
}

/**
 * Списания расхода Яндекс Директа за период: день, кампания CRM и кампании
 * Директа, за которые списали, а также конверсии (цели Метрики) этого дня —
 * у кампаний с оплатой за конверсии именно за них идёт списание.
 * Деньги в ответе — рубли.
 *
 * @example client.admin.crm.directExpenses({ from: "2026-11-01", to: "2026-11-30" })
 */
export const directExpenses = adminProcedure
  .input(
    z.object({
      from: daySchema.optional(),
      to: daySchema.optional(),
    }),
  )
  .handler(async ({ context, input }) => {
    const dates = [
      input.from ? sql`and e.spent_on >= ${input.from}` : sql``,
      input.to ? sql`and e.spent_on <= ${input.to}` : sql``,
    ];
    const [expenseRows, links] = await Promise.all([
      rowsOf<RawRow>(
        context.db,
        sql`
          select e.id, e.spent_on::text as spent_on, e.amount, e.campaign_id,
            c.name as campaign_name, c.direct_campaign_id
          from ad_expenses e
          join ad_campaigns c on c.id = e.campaign_id
          where e.source = 'yandex_direct'
            ${sql.join(dates, sql` `)}
          order by e.spent_on desc, e.created_at desc`,
      ),
      context.db.select().from(adCampaignDirectIds),
    ]);

    const expenses: DirectExpenseRow[] = expenseRows.map((row) => ({
      id: String(row.id),
      spentOn: String(row.spent_on),
      amount: num(row.amount),
      campaignId: String(row.campaign_id),
      campaignName: str(row.campaign_name) ?? "Кампания",
      directCampaignId:
        row.direct_campaign_id == null ? null : num(row.direct_campaign_id),
    }));

    // Статистику Директа читаем только за дни списаний и только по
    // привязанным кампаниям — таблица гранулярная и большая.
    const linked = links.map((link) => link.directCampaignId);
    const primary = expenses
      .map((expense) => expense.directCampaignId)
      .filter((id): id is number => id != null);
    const directIds = [...new Set([...primary, ...linked])];
    const days = expenses.map((expense) => expense.spentOn).sort();
    const firstDay = days[0];
    const lastDay = days.at(-1);

    let stats: DirectStatRow[] = [];
    let goalRows: DirectGoalRow[] = [];
    if (directIds.length > 0 && firstDay && lastDay) {
      const inIds = sql.join(
        directIds.map((id) => sql`${id}`),
        sql`, `,
      );
      const window = sql`s.date >= ${firstDay} and s.date <= ${lastDay} and s.campaign_id in (${inIds})`;
      const [statRows, conversionRows] = await Promise.all([
        rowsOf<RawRow>(
          context.db,
          sql`
            select s.date::text as date, s.campaign_id::text as direct_campaign_id,
              max(s.campaign_name) as campaign_name,
              sum(s.clicks)::float8 as clicks,
              sum(s.cost)::float8 as cost
            from direct_stats s
            where ${window}
            group by s.date, s.campaign_id`,
        ),
        rowsOf<RawRow>(
          context.db,
          sql`
            select s.date::text as date, s.campaign_id::text as direct_campaign_id,
              goal.key as goal_id,
              sum(goal.value::numeric)::float8 as count
            from direct_stats s
            cross join lateral jsonb_each_text(s.conversions) as goal
            where ${window} and s.conversions is not null
            group by s.date, s.campaign_id, goal.key`,
        ),
      ]);
      stats = statRows.map((row) => ({
        date: String(row.date),
        directCampaignId: num(row.direct_campaign_id),
        campaignName: str(row.campaign_name),
        clicks: num(row.clicks),
        cost: num(row.cost),
      }));
      goalRows = conversionRows.map((row) => ({
        date: String(row.date),
        directCampaignId: num(row.direct_campaign_id),
        goalId: String(row.goal_id),
        count: num(row.count),
      }));
    }

    const goalIds = [...new Set(goalRows.map((row) => row.goalId))].filter(
      (id) => id !== "all",
    );
    const goalNames = new Map<string, string>();
    if (goalIds.length > 0) {
      const goals = await context.db
        .select({ id: metrikaGoals.id, name: metrikaGoals.name })
        .from(metrikaGoals);
      for (const goal of goals) {
        goalNames.set(String(goal.id), goal.name);
      }
    }

    return buildDirectExpenses(expenses, links, stats, goalRows, goalNames);
  });
