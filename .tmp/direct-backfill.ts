import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

const client = createORPCClient(
  new RPCLink({
    origin: "https://stariva.ru",
    url: "/api/rpc",
    headers: { authorization: `Bearer ${process.env.JOBS_SECRET}` },
  }),
) as unknown as {
  jobs: { analytics: { directReport: (input: {
    report: "stats"; from: string; to: string;
  }) => Promise<{ rows: number; goals: number; expenseDays?: number }> } };
};

const ranges = [
  { from: "2026-10-24", to: "2026-11-06" },
  { from: "2026-11-07", to: "2026-11-20" },
  { from: "2026-11-21", to: "2026-12-01" },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

for (const range of ranges) {
  for (let attempt = 1; attempt <= 20; attempt++) {
    try {
      const result = await client.jobs.analytics.directReport({
        report: "stats",
        ...range,
      });
      console.log(`${range.from}..${range.to}:`, JSON.stringify(result));
      break;
    } catch (error) {
      const err = error as { code?: string; message?: string };
      if (err.code === "ANALYTICS_PENDING") {
        console.log(`${range.from}..${range.to}: отчёт ещё строится, жду…`);
        await sleep(60_000);
        continue;
      }
      console.error(`${range.from}..${range.to}: ошибка`, err.code, err.message);
      throw error;
    }
  }
}
console.log("done");
