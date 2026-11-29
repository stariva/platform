import { asc, db, inArray, sql } from "@stariva/db";
import { type OzonPickupPoint, ozonPickupPoints } from "@stariva/db/schema";
import { normalizePointInfo, type OzonPointInfo } from "./point-info";
import type { PickupPoint, PickupPointLocation } from "./types";

export interface NearbyPickupPointLocation extends PickupPointLocation {
  distanceKm: number;
}

/**
 * Ближайшие активные ПВЗ из локального кэша в Postgres. Сортировка и усечение
 * происходят в БД: в память web-пода попадает не больше `limit` строк, а не
 * общероссийский список Ozon на сотню тысяч точек.
 */
export async function getNearbyPickupPointLocations(
  latitude: number,
  longitude: number,
  limit: number,
): Promise<NearbyPickupPointLocation[]> {
  const distanceKm = sql<number>`6371 * 2 * asin(sqrt(least(1,
    power(sin(radians(${ozonPickupPoints.lat} - ${latitude}) / 2), 2) +
    cos(radians(${latitude})) * cos(radians(${ozonPickupPoints.lat})) *
    power(sin(radians(${ozonPickupPoints.lon} - ${longitude}) / 2), 2)
  )))`;
  return db
    .select({
      id: ozonPickupPoints.id,
      latitude: ozonPickupPoints.lat,
      longitude: ozonPickupPoints.lon,
      distanceKm,
    })
    .from(ozonPickupPoints)
    .where(sql`${ozonPickupPoints.isActive} = true`)
    .orderBy(asc(distanceKm))
    .limit(limit);
}

type PointMeta = Partial<{
  type: unknown;
  description: unknown;
  addressDetails: unknown;
  holidays: unknown;
  images: unknown;
  rating: unknown;
  storageDays: unknown;
}>;

function metaString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

/** Восстанавливает форму point/info из строки локального кэша. */
export function normalizeDbPickupPoint(
  row: OzonPickupPoint,
): PickupPoint | null {
  const mapPointId = Number(row.id);
  if (!Number.isSafeInteger(mapPointId) || mapPointId <= 0) return null;
  const meta = (row.meta ?? {}) as PointMeta;
  const details = (meta.addressDetails ?? {}) as Partial<
    Record<"city" | "region" | "street" | "house", unknown>
  >;
  const addressDetails = {
    city: metaString(details.city) ?? row.city ?? undefined,
    region: metaString(details.region),
    street: metaString(details.street),
    house: metaString(details.house),
  };
  const info: OzonPointInfo = {
    enabled: row.isActive,
    delivery_method: {
      map_point_id: mapPointId,
      address: row.address,
      address_details: Object.values(addressDetails).some(Boolean)
        ? addressDetails
        : undefined,
      coordinates: { lat: row.lat, long: row.lon },
      delivery_type:
        typeof meta.type === "string" ? { name: meta.type } : undefined,
      description:
        typeof meta.description === "string" ? meta.description : undefined,
      holidays: meta.holidays as OzonPointInfo["delivery_method"]["holidays"],
      images: meta.images as OzonPointInfo["delivery_method"]["images"],
      name: row.name,
      pvz_rating: typeof meta.rating === "number" ? meta.rating : undefined,
      storage_period:
        typeof meta.storageDays === "number" ? meta.storageDays : undefined,
      working_hours:
        row.workingHours as OzonPointInfo["delivery_method"]["working_hours"],
    },
  };
  return normalizePointInfo(info);
}

/**
 * Подробности пунктов из локального кэша. `unavailable` — id, которых нет
 * в кэше или которые синхронизация уже пометила закрытыми.
 */
export async function getCachedPickupPointsInfo(
  ids: string[],
): Promise<{ points: PickupPoint[]; unavailable: string[] }> {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return { points: [], unavailable: [] };
  const rows = await db
    .select()
    .from(ozonPickupPoints)
    .where(inArray(ozonPickupPoints.id, uniqueIds));
  const byId = new Map(rows.map((row) => [row.id, row]));

  const points: PickupPoint[] = [];
  const unavailable: string[] = [];
  for (const id of uniqueIds) {
    const row = byId.get(id);
    const point = row?.isActive ? normalizeDbPickupPoint(row) : null;
    if (point) points.push(point);
    else unavailable.push(id);
  }
  return { points, unavailable };
}
