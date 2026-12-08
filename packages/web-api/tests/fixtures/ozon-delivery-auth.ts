import { mock } from "bun:test";
import assert from "node:assert/strict";
import { and, eq, lte, type SQL, sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

let row: { refreshToken: string } | null = { refreshToken: "r1" };
const events: string[] = [];
const rotatedTo: string[] = [];
let failNextRotationUpdate = false;
let afterRollback: (() => Promise<void>) | undefined;
const pickupUpsertSizes: number[] = [];
const pickupUpsertedRows: Array<Record<string, unknown>> = [];
let pickupDeactivated = 0;
let deactivatedAt: Date | undefined;
let skipPickupWrites = false;

function sqlText(command: unknown): string {
  return new PgDialect().sqlToQuery(command as SQL).sql;
}

function makeTx() {
  let hasStatementTimeout = false;
  return {
    execute: async (command: unknown) => {
      const text = sqlText(command);
      if (text.includes("set_config('statement_timeout'")) {
        hasStatementTimeout = true;
      }
      if (text.includes("pg_advisory_xact_lock")) events.push("lock");
      if (text.includes("pg_try_advisory_xact_lock")) {
        return { rows: [{ acquired: true }] };
      }
      return { rows: [] };
    },
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (row ? [{ ...row }] : []),
        }),
      }),
    }),
    insert: () => ({
      values: (values: { refreshToken: string } | Array<{ id: string }>) => {
        if (Array.isArray(values)) {
          return {
            onConflictDoUpdate: () => ({
              returning: async () => {
                assert.ok(hasStatementTimeout);
                pickupUpsertSizes.push(values.length);
                pickupUpsertedRows.push(...values);
                events.push("pvz-upsert");
                return skipPickupWrites ? [] : values.map(({ id }) => ({ id }));
              },
            }),
          };
        }
        const apply = async () => {
          row = { refreshToken: values.refreshToken };
          return [];
        };
        return {
          onConflictDoNothing: () => ({
            returning: async () => {
              if (row) return [];
              await apply();
              return [{ id: "current" }];
            },
          }),
          onConflictDoUpdate: apply,
        };
      },
    }),
    update: () => ({
      set: (values: {
        refreshToken?: string;
        isActive?: boolean;
        syncedAt?: Date;
      }) => ({
        where: () => ({
          returning: async () => {
            if (typeof values.refreshToken !== "string") {
              assert.equal(values.isActive, false);
              deactivatedAt = values.syncedAt;
              pickupDeactivated += 1;
              events.push("pvz-deactivate");
              return [{ id: "deactivated" }];
            }
            if (failNextRotationUpdate) {
              failNextRotationUpdate = false;
              throw new Error("connection lost after OAuth rotation");
            }
            rotatedTo.push(values.refreshToken);
            row = { refreshToken: values.refreshToken };
            return [{ id: "current" }];
          },
        }),
      }),
    }),
  };
}

mock.module("@stariva/db", () => ({ and, db: {}, eq, lte, sql }));
mock.module("@stariva/db/client", () => ({
  createDatabase: () => ({
    transaction: async (callback: (tx: unknown) => Promise<unknown>) => {
      const snapshot = row;
      try {
        return await callback(makeTx());
      } catch (error) {
        row = snapshot;
        const onRollback = afterRollback;
        afterRollback = undefined;
        await onRollback?.();
        throw error;
      }
    },
  }),
}));
mock.module("@stariva/config", () => ({
  logger: { info() {}, warn() {}, error() {} },
}));
mock.module("../../src/env", () => ({
  env: {
    OZON_DELIVERY_CLIENT_ID: "client-id",
    OZON_DELIVERY_CLIENT_SECRET: "client-secret",
    OZON_DELIVERY_REFRESH_TOKEN: "seed",
  },
}));

const {
  accessTokenExpiry,
  getOzonDeliveryAccessToken,
  invalidateOzonDeliveryAccessToken,
  isOzonDeliveryConfigured,
  persistOzonDeliveryRefreshToken,
} = await import("../../src/services/ozon-delivery-auth");
const { syncOzonPickupPoints } = await import("../../src/services/ozon-pvz");

// expires_in у Ozon — абсолютный unix timestamp, а не время жизни
{
  const nowSec = Math.floor(Date.now() / 1000);
  const absolute = accessTokenExpiry("not-a-jwt", nowSec + 3600);
  assert.ok(
    Math.abs(absolute - (Date.now() + 3_540_000)) < 5_000,
    `absolute expires_in: expected ~1h ahead, got ${absolute - Date.now()}ms`,
  );
  const relative = accessTokenExpiry("not-a-jwt", 3600);
  assert.ok(
    Math.abs(relative - (Date.now() + 3_540_000)) < 5_000,
    `relative expires_in: expected ~1h ahead, got ${relative - Date.now()}ms`,
  );
}

const POINT_LIST_URL = "https://api-seller.ozon.ru/v1/delivery/point/list";
const POINT_INFO_URL = "https://api-seller.ozon.ru/v1/delivery/point/info";
const pickupInfoBatchSizes: number[] = [];
const pointInfoRequestedAt: number[] = [];
let pointInfo429sRemaining = 0;
let pointInfo429sSeen = 0;
let refreshCount = 0;
let pickupPointsStatus = 500;
let listOverride: object | undefined;
let pointListRequestedAt = 0;
let testcookieDanced = false;
const requestedRefreshTokens: string[] = [];
globalThis.fetch = mock(async (url, init) => {
  // Антибот перед ozon.ru: первый запрос без куки отбивается 307 с
  // Set-Cookie и Location на тот же путь с __rr; клиент обязан повторить
  // запрос с кукой, сохранив метод, тело и Authorization
  if (String(url).startsWith(POINT_LIST_URL)) {
    const headers = new Headers(init?.headers);
    if (!headers.get("cookie")?.includes("__Secure-ETC=")) {
      return new Response(null, {
        status: 307,
        headers: {
          location: `${POINT_LIST_URL}?__rr=1`,
          "set-cookie": "__Secure-ETC=test-value; path=/; HttpOnly",
        },
      });
    }
    testcookieDanced = true;
    assert.equal(headers.get("Authorization"), `Bearer access-${refreshCount}`);
    if (pickupPointsStatus !== 200) {
      return new Response(null, { status: pickupPointsStatus });
    }
    pointListRequestedAt = Date.now();
    if (listOverride) return Response.json(listOverride);
    // Make a timestamp assigned after the response observably newer.
    await Bun.sleep(10);
    return Response.json({
      points: Array.from({ length: 101 }, (_, index) => {
        const id = 1_000_000 + index;
        return {
          map_point_id: id,
          coordinate: { lat: 55 + index / 10_000, long: 37 + index / 10_000 },
        };
      }),
    });
  }
  if (String(url).startsWith(POINT_INFO_URL)) {
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("Authorization"), `Bearer access-${refreshCount}`);
    const payload = JSON.parse(String(init?.body)) as {
      map_point_ids?: unknown;
    };
    assert.ok(Array.isArray(payload.map_point_ids));
    const ids = payload.map_point_ids as number[];
    pickupInfoBatchSizes.push(ids.length);
    pointInfoRequestedAt.push(Date.now());
    if (pointInfo429sRemaining > 0) {
      pointInfo429sRemaining -= 1;
      pointInfo429sSeen += 1;
      return new Response(
        JSON.stringify({
          code: 8,
          message: "You have reached request rate limit per second",
        }),
        {
          status: 429,
          headers: {
            "content-type": "application/json",
            "retry-after": "0",
          },
        },
      );
    }
    return Response.json({
      points: ids.map((id) => ({
        enabled: true,
        delivery_method: {
          map_point_id: id,
          address: `Россия, Москва, Тверская улица, ${id % 100}`,
          address_details: {
            city: "Москва",
            region: "Москва",
            street: "Тверская улица",
            house: String(id % 100),
          },
          coordinates: {
            lat: 55 + (id % 1000) / 10_000,
            long: 37 + (id % 1000) / 10_000,
          },
          delivery_type: { id: 1, name: "ПВЗ" },
          name: `Пункт ${id}`,
        },
      })),
    });
  }
  refreshCount += 1;
  const headers = new Headers(init?.headers);
  assert.match(headers.get("Content-Type") ?? "", /application\/json/);
  const payload = JSON.parse(String(init?.body)) as { refresh_token?: unknown };
  if (typeof payload.refresh_token !== "string") {
    throw new Error("refresh_token missing from OAuth payload");
  }
  const refreshToken = payload.refresh_token;
  requestedRefreshTokens.push(refreshToken);
  events.push(`fetch:${refreshToken}`);
  return Response.json({
    access_token: `access-${refreshCount}`,
    refresh_token: `r${refreshCount + 1}`,
    expires_in: 3600,
  });
}) as unknown as typeof fetch;

assert.equal(isOzonDeliveryConfigured(), true);

const first = await getOzonDeliveryAccessToken();
assert.equal(first, "access-1");
assert.deepEqual(requestedRefreshTokens, ["r1"]);
assert.deepEqual(rotatedTo, ["r2"]);
assert.equal(row?.refreshToken, "r2");
assert.ok(events.indexOf("lock") < events.indexOf("fetch:r1"));

// Кэш не делает лишний refresh.
assert.equal(await getOzonDeliveryAccessToken(), "access-1");
assert.equal(refreshCount, 1);

// После 401 следующий refresh обязан использовать уже отротированный токен.
invalidateOzonDeliveryAccessToken(first);
assert.equal(await getOzonDeliveryAccessToken(), "access-2");
assert.deepEqual(requestedRefreshTokens, ["r1", "r2"]);
assert.equal(row?.refreshToken, "r3");

// Одновременные вызовы в одном процессе делят один OAuth refresh.
invalidateOzonDeliveryAccessToken("access-2");
const before = refreshCount;
const [left, right] = await Promise.all([
  getOzonDeliveryAccessToken(),
  getOzonDeliveryAccessToken(),
]);
assert.equal(left, right);
assert.equal(refreshCount, before + 1);

// Ручная переавторизация тоже идёт через lock и сбрасывает access-кэш.
const locksBefore = events.filter((event) => event === "lock").length;
await persistOzonDeliveryRefreshToken("manual-r1");
assert.equal(row?.refreshToken, "manual-r1");
assert.equal(
  events.filter((event) => event === "lock").length,
  locksBefore + 1,
);
const nextAccessToken = `access-${refreshCount + 1}`;
assert.equal(await getOzonDeliveryAccessToken(), nextAccessToken);
assert.equal(requestedRefreshTokens.at(-1), "manual-r1");

// Если соединение с БД умерло уже после ротации у Ozon, новый refresh_token
// сохраняется повторной conditional-write попыткой, а не теряется.
invalidateOzonDeliveryAccessToken(nextAccessToken);
failNextRotationUpdate = true;
const recoveredAccessToken = `access-${refreshCount + 1}`;
assert.equal(await getOzonDeliveryAccessToken(), recoveredAccessToken);
assert.equal(row?.refreshToken, `r${refreshCount + 1}`);
assert.equal(requestedRefreshTokens.at(-1), "r5");

// Откат первой ротации удаляет строку, вставленную из seed.
invalidateOzonDeliveryAccessToken(recoveredAccessToken);
row = null;
failNextRotationUpdate = true;
const recoveredSeedAccessToken = await getOzonDeliveryAccessToken();
const rotatedSeed = `r${refreshCount + 1}`;
assert.equal(requestedRefreshTokens.at(-1), "seed");
invalidateOzonDeliveryAccessToken(recoveredSeedAccessToken);
const afterSeed = await getOzonDeliveryAccessToken();
assert.equal(requestedRefreshTokens.at(-1), rotatedSeed);

// Ручная переавторизация может записать токен между откатом и recovery.
invalidateOzonDeliveryAccessToken(afterSeed);
row = null;
failNextRotationUpdate = true;
afterRollback = () => persistOzonDeliveryRefreshToken("manual-after-rollback");
await assert.rejects(getOzonDeliveryAccessToken(), /connection lost/);
const manualAccessToken = await getOzonDeliveryAccessToken();
assert.equal(requestedRefreshTokens.at(-1), "manual-after-rollback");

await assert.rejects(
  syncOzonPickupPoints(),
  /ozon_delivery_pvz_request_failed_500/,
);
// До финального ответа Ozon запрос прошёл testcookie-проверку: 307 → повтор с кукой
assert.ok(testcookieDanced);
assert.equal(await getOzonDeliveryAccessToken(), manualAccessToken);
pickupPointsStatus = 401;
await assert.rejects(
  syncOzonPickupPoints(),
  /ozon_delivery_pvz_request_failed_401/,
);
const refreshedAfter401 = await getOzonDeliveryAccessToken();
assert.notEqual(refreshedAfter401, manualAccessToken);
invalidateOzonDeliveryAccessToken(manualAccessToken);
assert.equal(await getOzonDeliveryAccessToken(), refreshedAfter401);

// Успешный прогон пишет point/info пачками сразу в БД и только затем
// деактивирует пропавшие пункты: регрессия к одному большому upsert здесь
// видна по размерам пачек.
pickupPointsStatus = 200;
for (const malformedList of [
  { points: {} },
  { points: [{ map_point_id: 1_000_000 }, { map_point_id: 0 }] },
]) {
  listOverride = malformedList;
  await assert.rejects(
    syncOzonPickupPoints(),
    /ozon_delivery_pvz_bad_list_response/,
  );
}
assert.deepEqual(pickupInfoBatchSizes, []);
assert.deepEqual(pickupUpsertSizes, []);
assert.equal(pickupDeactivated, 0);
listOverride = undefined;

const successfulSync = await syncOzonPickupPoints();
assert.equal(successfulSync.upserted, 101);
assert.equal(successfulSync.deactivated, 1);
assert.equal(pickupDeactivated, 1);
assert.deepEqual(
  [...pickupInfoBatchSizes].sort((left, right) => left - right),
  [1, 100],
);
assert.deepEqual(
  [...pickupUpsertSizes].sort((left, right) => left - right),
  [1, 100],
);
assert.equal(pointInfoRequestedAt.length, 2);
const firstSyncInfoTimes = [...pointInfoRequestedAt].sort(
  (left, right) => left - right,
);
assert.ok(
  (firstSyncInfoTimes.at(-1) ?? 0) - (firstSyncInfoTimes[0] ?? 0) >= 75,
);
assert.equal(pickupUpsertedRows.length, 101);
const firstUpsertedMeta = pickupUpsertedRows[0]?.meta as {
  addressDetails?: { city?: string };
};
assert.equal(firstUpsertedMeta.addressDetails?.city, "Москва");
const deactivateAt = events.lastIndexOf("pvz-deactivate");
assert.ok(deactivateAt > events.lastIndexOf("pvz-upsert"));

const syncVersion = pickupUpsertedRows[0]?.syncedAt;
assert.ok(syncVersion instanceof Date);
assert.ok(syncVersion.getTime() <= pointListRequestedAt);
assert.equal(deactivatedAt?.getTime(), syncVersion.getTime());

// SQL can reject all valid candidates as stale. Their presence still permits
// deactivation, whose own version predicate protects newer rows.
skipPickupWrites = true;
const staleSync = await syncOzonPickupPoints();
assert.equal(staleSync.upserted, 0);
assert.equal(staleSync.deactivated, 1);

listOverride = { points: [] };
const emptySync = await syncOzonPickupPoints();
assert.equal(emptySync.upserted, 0);
assert.equal(emptySync.deactivated, 0);
assert.equal(pickupDeactivated, 2);

skipPickupWrites = false;
pointInfo429sRemaining = 2;
pointInfo429sSeen = 0;
listOverride = {
  points: [
    {
      map_point_id: 2_000_000,
      coordinate: { lat: 56, long: 38 },
    },
  ],
};
const retriedSync = await syncOzonPickupPoints();
assert.equal(retriedSync.upserted, 1);
assert.equal(pointInfo429sSeen, 2);
