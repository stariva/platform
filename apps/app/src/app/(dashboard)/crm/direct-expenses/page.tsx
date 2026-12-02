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
import { Badge } from "@stariva/ui/reui";
import Link from "next/link";
import { formatDay } from "~/components/crm/crm-meta";
import {
  type PeriodParams,
  PeriodPicker,
  resolvePeriod,
} from "~/components/crm/period";
import { Stat } from "~/components/crm/stat";
import { SiteHeader } from "~/components/layout";
import { api } from "~/orpc/server";

export const dynamic = "force-dynamic";

type Report = Awaited<ReturnType<typeof api.admin.crm.directExpenses>>;

const money = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat("ru-RU");
const decimal = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

/** Списания Яндекс Директа по дням: кампания, сумма и конверсии дня. */
export default async function DirectExpensesPage({
  searchParams,
}: {
  searchParams: Promise<PeriodParams>;
}) {
  const { today, preset, range } = resolvePeriod(await searchParams);
  const report = await api.admin.crm.directExpenses(range);
  const { totals } = report;

  return (
    <>
      <SiteHeader title="Списания Директа" />
      <div className="flex flex-col gap-6 px-4 pb-10 lg:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Списания Яндекс Директа
          </h1>
          <p className="text-muted-foreground max-w-3xl text-sm">
            Каждая строка — списание за день по кампании: за какую кампанию
            Директа и какие конверсии его получили. Конверсии — цели Метрики из
            статистики Директа за тот же день; цена конверсии — списание дня,
            делённое на все конверсии. У кампаний с оплатой за клики конверсий
            может не быть.
          </p>
        </div>

        <PeriodPicker
          basePath="/crm/direct-expenses"
          preset={preset}
          range={range}
          today={today}
        />

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Stat label="Списано" value={money.format(totals.amount)} />
          <Stat label="Списаний" value={integer.format(totals.days)} />
          <Stat label="Клики" value={integer.format(totals.clicks)} />
          <Stat label="Конверсии" value={decimal.format(totals.conversions)} />
          <Stat
            label="Цена конверсии"
            value={
              totals.costPerConversion != null
                ? money.format(totals.costPerConversion)
                : "—"
            }
            hint={
              totals.goals.length > 0
                ? totals.goals
                    .map(
                      (goal) =>
                        `${goal.goalName} × ${decimal.format(goal.count)}`,
                    )
                    .join(" · ")
                : undefined
            }
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Списания по дням</CardTitle>
            <CardDescription>
              Новые сверху. Суммы с НДС, как их показывает Директ.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Дата</TableHead>
                  <TableHead>Кампания</TableHead>
                  <TableHead>Кампания в Директе</TableHead>
                  <TableHead>Конверсии</TableHead>
                  <TableHead className="text-right">Клики</TableHead>
                  <TableHead className="text-right">Списано</TableHead>
                  <TableHead className="pr-6 text-right">
                    Цена конверсии
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.rows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-muted-foreground h-24 text-center"
                    >
                      Списаний за период нет
                    </TableCell>
                  </TableRow>
                )}
                {report.rows.map((row) => (
                  <ExpenseRow key={row.id} row={row} />
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function ExpenseRow({ row }: { row: Report["rows"][number] }) {
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap pl-6">
        {formatDay(row.spentOn)}
      </TableCell>
      <TableCell>
        <Link
          href={`/crm/campaigns/${row.campaignId}`}
          className="font-medium hover:underline"
        >
          {row.campaignName}
        </Link>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {row.directCampaigns.length === 0
          ? "—"
          : row.directCampaigns.map((campaign) => (
              <div key={campaign.id} className="whitespace-nowrap">
                <span className="tabular-nums">{campaign.id}</span>
                {campaign.name ? ` · ${campaign.name}` : ""}
              </div>
            ))}
      </TableCell>
      <TableCell>
        {row.conversions.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <div className="flex max-w-[320px] flex-wrap gap-1">
            {row.conversions.map((goal) => (
              <Badge key={goal.goalId} variant="outline">
                {goal.goalName}
                {goal.count > 1 ? ` × ${decimal.format(goal.count)}` : ""}
              </Badge>
            ))}
          </div>
        )}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {integer.format(row.clicks)}
      </TableCell>
      <TableCell className="text-right whitespace-nowrap tabular-nums">
        {money.format(row.amount)}
      </TableCell>
      <TableCell className="pr-6 text-right whitespace-nowrap tabular-nums">
        {row.costPerConversion != null
          ? money.format(row.costPerConversion)
          : "—"}
      </TableCell>
    </TableRow>
  );
}
