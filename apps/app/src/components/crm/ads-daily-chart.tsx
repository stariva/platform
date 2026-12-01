"use client";

import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@stariva/ui";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";
import { rubles } from "./crm-meta";

const config = {
  spend: {
    label: "Расход",
    theme: { light: "#e8764a", dark: "#f0825d" },
  },
  revenue: {
    label: "Выручка",
    theme: { light: "#1baf7a", dark: "#27c98f" },
  },
  profit: {
    label: "Прибыль",
    theme: { light: "#2a78d6", dark: "#63a4ef" },
  },
} satisfies ChartConfig;

const dayFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const compact = new Intl.NumberFormat("ru-RU", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export interface AdsDailyPoint {
  date: string;
  spend: number;
  revenue: number;
  profit: number;
}

/** Динамика рекламных денег по дням: расход столбиками, выручка и прибыль линиями. */
export function AdsDailyChart({ days }: { days: AdsDailyPoint[] }) {
  const hasData = days.some(
    (day) => day.spend > 0 || day.revenue > 0 || day.profit !== 0,
  );
  if (!hasData) {
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">
        За выбранный период нет рекламных расходов и выручки
      </p>
    );
  }
  return (
    <ChartContainer config={config} className="aspect-auto h-[300px] w-full">
      <ComposedChart data={days} margin={{ left: 4, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
          tickFormatter={(value: string) =>
            dayFormatter.format(new Date(`${value}T00:00:00Z`))
          }
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={48}
          tickFormatter={(value: number) => compact.format(value)}
        />
        <ChartTooltip
          cursor={{ fillOpacity: 0.25 }}
          content={
            <ChartTooltipContent
              labelFormatter={(value) =>
                dayFormatter.format(new Date(`${value}T00:00:00Z`))
              }
              formatter={(value, name, item) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={{ background: item.color }}
                    />
                    <span className="text-muted-foreground">
                      {config[String(name) as keyof typeof config]?.label ??
                        name}
                    </span>
                  </span>
                  <span className="text-foreground font-mono font-medium tabular-nums">
                    {rubles.format(Number(value))}
                  </span>
                </div>
              )}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="spend"
          fill="var(--color-spend)"
          radius={[4, 4, 0, 0]}
          maxBarSize={26}
        />
        <Line
          type="monotone"
          dataKey="revenue"
          stroke="var(--color-revenue)"
          strokeWidth={2.5}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="profit"
          stroke="var(--color-profit)"
          strokeWidth={2}
          dot={false}
        />
      </ComposedChart>
    </ChartContainer>
  );
}
