import { NextResponse } from "next/server";
import { isOzonDeliveryConfigured } from "@/lib/ozon-delivery/auth";
import {
  excludePostamatsFromSelection,
  getCachedPickupPointsInfo,
  getNearbyPickupPointLocations,
} from "@/lib/ozon-delivery/pickup-points-cache";
import type {
  PickupPoint,
  PickupPointsNearbyResponse,
} from "@/lib/ozon-delivery/types";

export const runtime = "nodejs";

// Ищем ближайшие пункты выдачи вокруг адреса, который выбрал покупатель.
// Радиус расширяем по шагам: в крупных городах хватает и 30 км, а для
// покупателей из небольших населённых пунктов без пункта поблизости
// показываем ближайшие из более широкого круга, а не пустой список.
const RADIUS_TIERS_KM = [30, 100, 300];
const FALLBACK_LIMIT = 20;
// В Москве в радиусе 30 км — тысячи пунктов; покупателю нужны ближайшие,
// а карте хватает этого количества, чтобы можно было подвигать её вокруг.
const MAX_LOCATIONS = 1500;
// Для ближайших пунктов сразу отдаём адреса, чтобы список не мигал.
const NEAREST_WITH_DETAILS = 12;

export async function GET(request: Request) {
  if (!isOzonDeliveryConfigured()) {
    return NextResponse.json(
      { error: "Доставка Ozon временно недоступна" },
      { status: 503 },
    );
  }

  const params = new URL(request.url).searchParams;
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  if (
    !params.get("lat") ||
    !params.get("lon") ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon)
  ) {
    return NextResponse.json(
      { error: "Не указаны координаты адреса" },
      { status: 400 },
    );
  }

  try {
    // Postgres сортирует кэш ПВЗ и возвращает только первые MAX_LOCATIONS
    // строк: общероссийский список Ozon больше не разворачивается в памяти
    // web-пода на каждый чекаут.
    const rows = await getNearbyPickupPointLocations(lat, lon, MAX_LOCATIONS);
    const nearestKm = rows[0]?.distanceKm ?? Infinity;
    const radiusKm = RADIUS_TIERS_KM.find((radius) => nearestKm <= radius);
    const selectedRows =
      radiusKm === undefined
        ? rows.slice(0, FALLBACK_LIMIT)
        : rows.filter((row) => row.distanceKm <= radiusKm);
    const selected = selectedRows.map(({ id, latitude, longitude }) => ({
      id,
      latitude,
      longitude,
    }));

    // Адреса ближайших — косметика для списка: если их не удалось прочитать,
    // отдаём карту с координатами без адресов, и пикер покажет пункты с
    // «адрес уточняется», а не пустой экран
    let nearest: PickupPoint[] = [];
    let unavailable: string[] = [];
    try {
      ({ points: nearest, unavailable } = excludePostamatsFromSelection(
        await getCachedPickupPointsInfo(
          selected.slice(0, NEAREST_WITH_DETAILS).map((p) => p.id),
        ),
      ));
    } catch (error) {
      console.warn(
        "[checkout/pickup-points] Не удалось прочитать адреса ближайших пунктов:",
        error,
      );
    }
    const hidden = new Set(unavailable);

    const body: PickupPointsNearbyResponse = {
      locations: selected.filter((p) => !hidden.has(p.id)),
      nearest,
      expanded: radiusKm !== RADIUS_TIERS_KM[0],
    };
    return NextResponse.json(body, {
      headers: { "Cache-Control": "private, max-age=300" },
    });
  } catch (error) {
    console.error("[checkout/pickup-points] Ошибка:", error);
    return NextResponse.json(
      { error: "Не удалось загрузить пункты выдачи" },
      { status: 502 },
    );
  }
}
