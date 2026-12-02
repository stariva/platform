import { expect, test } from "bun:test";
import {
  assignDirectConversions,
  buildAdvertisingAlerts,
  buildAdvertisingDaily,
  buildCohorts,
  directDerived,
} from "./advertising-model";
import { buildClients, type Deal, moscowDay } from "./model";

const touch = (source: string, campaign?: string) => ({
  first: {
    utm_source: source,
    utm_campaign: campaign,
    landing: "/",
    at: "2026-10-01T10:00:00Z",
  },
  last: {
    utm_source: source,
    utm_campaign: campaign,
    landing: "/",
    at: "2026-10-01T10:00:00Z",
  },
});

function deal(overrides: Partial<Deal> & Pick<Deal, "id">): Deal {
  return {
    kind: "product",
    label: `Заказ ${overrides.id}`,
    status: "paid",
    createdAt: new Date("2026-10-01T10:00:00Z"),
    payments: [],
    attribution: null,
    name: "Анна",
    phone: null,
    emails: [],
    userId: null,
    clientId: null,
    campaignId: null,
    ...overrides,
  };
}

const campaigns = [{ id: "direct", utmSource: "yandex", utmCampaign: null }];

test("direct metrics derive ctr, cpc and conversion cost", () => {
  expect(
    directDerived({
      impressions: 1000,
      clicks: 50,
      cost: 750,
      conversions: 5,
      sessions: 40,
      bounces: 10,
    }),
  ).toMatchObject({ ctr: 5, cpc: 15, conversionCost: 150, bounceRate: 25 });
});

test("daily report keeps ad spend, revenue and direct traffic by day", () => {
  const clients = buildClients(
    [
      deal({
        id: "first",
        phone: "79161234567",
        createdAt: new Date("2026-10-01T08:00:00Z"),
        attribution: touch("yandex"),
        payments: [{ at: new Date("2026-10-02T09:00:00Z"), amount: 500000 }],
      }),
      deal({
        id: "organic",
        phone: "79990000000",
        payments: [{ at: new Date("2026-10-02T09:00:00Z"), amount: 900000 }],
      }),
    ],
    [],
    campaigns,
  );
  const rows = buildAdvertisingDaily(
    clients,
    [{ campaignId: "direct", spentOn: "2026-10-01", amount: 150000 }],
    { from: moscowDay("2026-10-01"), to: moscowDay("2026-10-03") },
    () => [{ at: new Date("2026-10-02T12:00:00Z"), amount: 100000 }],
    [{ date: "2026-10-01", cost: 150000, clicks: 12, impressions: 300 }],
  );
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    date: "2026-10-01",
    spend: 150000,
    leads: 1,
    directCost: 150000,
    directClicks: 12,
  });
  expect(rows[1]).toMatchObject({
    date: "2026-10-02",
    buyers: 1,
    paidDeals: 1,
    revenue: 500000,
    costs: 100000,
    profit: 400000,
  });
});

test("cohorts separate first purchase and repeat revenue", () => {
  const clients = buildClients(
    [
      deal({
        id: "a",
        phone: "79161234567",
        createdAt: new Date("2026-10-01T08:00:00Z"),
        attribution: touch("yandex"),
        payments: [
          { at: new Date("2026-10-02T09:00:00Z"), amount: 200000 },
          { at: new Date("2026-10-20T09:00:00Z"), amount: 300000 },
        ],
      }),
    ],
    [],
    campaigns,
  );
  const rows = buildCohorts(
    clients,
    { from: moscowDay("2026-10-01"), to: moscowDay("2026-11-01") },
    () => ({
      key: "c:direct",
      campaignId: "direct",
      name: "Директ",
      channel: "yandex_direct",
    }),
  );
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    month: "2026-10",
    buyers: 1,
    firstRevenue: 200000,
    revenue30: 500000,
    repeat30: 300000,
  });
});

test("alerts point to campaigns with spend and no buyers", () => {
  const alerts = buildAdvertisingAlerts({
    rows: [
      {
        key: "c:direct",
        source: { kind: "campaign", campaignId: "direct", manual: false },
        spend: 1500,
        leads: 4,
        buyers: 0,
        paidDeals: 0,
        revenue: 0,
        costs: 0,
      },
    ],
    campaigns: [{ id: "direct", name: "Директ", archived: false }],
    directCampaigns: [],
    totals: {
      spend: 1500,
      leads: 4,
      buyers: 0,
      paidDeals: 0,
      revenue: 0,
      costs: 0,
    },
  });
  expect(alerts[0]).toMatchObject({
    tone: "destructive",
    title: "Расход без новых покупателей",
    href: "/crm/campaigns/direct",
  });
});

test("sparse direct conversions are assigned to every matching report slice", () => {
  const row = (extra: Record<string, unknown>) => ({
    conversions: 0,
    ...extra,
  });
  const slices = {
    campaigns: [row({ campaign_id: "715" })],
    daily: [row({ date: "2026-11-01" })],
    placements: [
      row({
        ad_network_type: "unknown",
        placement: "",
        external_network_name: "",
      }),
    ],
    ads: [
      row({
        campaign_id: "715",
        ad_group_id: "900",
        ad_id: "",
        ad_format: "",
      }),
    ],
    devices: [row({ device: "unknown", mobile_platform: "" })],
    regions: [row({ location_name: "Неизвестно" })],
    demographics: [
      row({ gender: "UNKNOWN", age: "UNKNOWN", income_grade: "UNKNOWN" }),
    ],
  };

  assignDirectConversions(
    slices,
    [
      {
        campaign_id: "715",
        date: "2026-11-01",
        ad_group_id: "900",
        conversions: { goal: "2.5", ignored: 10 },
      },
    ],
    ["goal", "all"],
  );

  for (const rows of Object.values(slices)) {
    expect(rows[0]?.conversions).toBe(2.5);
  }
});
