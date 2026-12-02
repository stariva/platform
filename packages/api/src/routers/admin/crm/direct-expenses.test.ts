import { expect, test } from "bun:test";
import { buildDirectExpenses } from "./direct-expenses";

const goalNames = new Map([
  ["10", "Оплата заказа"],
  ["20", "Заявка"],
]);

test("expense merges clicks and conversions of every linked Direct campaign", () => {
  const report = buildDirectExpenses(
    [
      {
        id: "e1",
        spentOn: "2026-11-20",
        amount: 30_000,
        campaignId: "c1",
        campaignName: "Абажуры",
        directCampaignId: 100,
      },
    ],
    [{ campaignId: "c1", directCampaignId: 200 }],
    [
      {
        date: "2026-11-20",
        directCampaignId: 100,
        campaignName: "Абажуры — поиск",
        clicks: 12,
        cost: 200,
      },
      {
        date: "2026-11-20",
        directCampaignId: 200,
        campaignName: "Абажуры — РСЯ",
        clicks: 8,
        cost: 100,
      },
    ],
    [
      {
        date: "2026-11-20",
        directCampaignId: 100,
        goalId: "10",
        count: 1,
      },
      {
        date: "2026-11-20",
        directCampaignId: 200,
        goalId: "10",
        count: 2,
      },
      {
        date: "2026-11-20",
        directCampaignId: 200,
        goalId: "20",
        count: 1,
      },
    ],
    goalNames,
  );

  const [row] = report.rows;
  expect(row).toMatchObject({
    spentOn: "2026-11-20",
    amount: 300,
    clicks: 20,
    conversionsTotal: 4,
    costPerConversion: 75,
  });
  expect(row?.directCampaigns).toEqual([
    { id: "100", name: "Абажуры — поиск" },
    { id: "200", name: "Абажуры — РСЯ" },
  ]);
  expect(row?.conversions).toEqual([
    { goalId: "10", goalName: "Оплата заказа", count: 3 },
    { goalId: "20", goalName: "Заявка", count: 1 },
  ]);
  expect(report.totals).toMatchObject({
    amount: 300,
    clicks: 20,
    conversions: 4,
    days: 1,
    costPerConversion: 75,
  });
  expect(report.totals.goals).toEqual([
    { goalId: "10", goalName: "Оплата заказа", count: 3 },
    { goalId: "20", goalName: "Заявка", count: 1 },
  ]);
});

test("day without conversions has no price per conversion", () => {
  const report = buildDirectExpenses(
    [
      {
        id: "e1",
        spentOn: "2026-11-21",
        amount: 15_000,
        campaignId: "c1",
        campaignName: "Абажуры",
        directCampaignId: 100,
      },
    ],
    [],
    [
      {
        date: "2026-11-21",
        directCampaignId: 100,
        campaignName: null,
        clicks: 5,
        cost: 150,
      },
    ],
    [],
    goalNames,
  );

  const [row] = report.rows;
  expect(row).toMatchObject({
    clicks: 5,
    conversions: [],
    conversionsTotal: 0,
    costPerConversion: null,
  });
  expect(report.totals.costPerConversion).toBeNull();
});

test("goal names fall back to the generic label and the goal id", () => {
  const report = buildDirectExpenses(
    [
      {
        id: "e1",
        spentOn: "2026-11-22",
        amount: 10_000,
        campaignId: "c1",
        campaignName: "Абажуры",
        directCampaignId: 100,
      },
    ],
    [],
    [],
    [
      {
        date: "2026-11-22",
        directCampaignId: 100,
        goalId: "all",
        count: 2,
      },
      {
        date: "2026-11-22",
        directCampaignId: 100,
        goalId: "99",
        count: 1,
      },
    ],
    goalNames,
  );

  expect(report.rows[0]?.conversions).toEqual([
    { goalId: "all", goalName: "Все конверсии", count: 2 },
    { goalId: "99", goalName: "Цель 99", count: 1 },
  ]);
});
