import { logger } from "@stariva/config";
import { z } from "zod";
import { env } from "@/env";
import type { ExtractedAttributes, OzonProductInfoV3 } from "./transformers";
import { extractAttributes, ozonProductInfoV3Schema } from "./transformers";

const OZON_API_URL = "https://api-seller.ozon.ru";
const PRODUCT_LIST_PAGE_SIZE = 1000;
const PRODUCT_INFO_BATCH_SIZE = 1000;
const PRODUCT_ATTRIBUTES_BATCH_SIZE = 100;

interface OzonProductListResponse {
  result: {
    items: { product_id: number; offer_id: string }[];
    total_items?: number;
    last_id: string;
  };
}

function chunks<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

async function fetchProductIdsByVisibility(
  visibility: "ALL" | "ARCHIVED",
  clientId: string,
  apiKey: string,
): Promise<number[] | null> {
  const productIds: number[] = [];
  let lastId = "";

  while (true) {
    const res = await fetch(`${OZON_API_URL}/v3/product/list`, {
      signal: AbortSignal.timeout(6000),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Client-Id": clientId,
        "Api-Key": apiKey,
      },
      body: JSON.stringify({
        filter: { visibility },
        last_id: lastId,
        limit: PRODUCT_LIST_PAGE_SIZE,
      }),
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      const text = await res.text();
      logger.warn("ozon.list.failed", { visibility, status: res.status, text });
      return null;
    }

    const data: OzonProductListResponse = await res.json();
    productIds.push(...data.result.items.map((item) => item.product_id));
    const nextLastId = data.result.last_id;
    if (
      data.result.items.length < PRODUCT_LIST_PAGE_SIZE ||
      !nextLastId ||
      nextLastId === lastId
    ) {
      return productIds;
    }
    lastId = nextLastId;
  }
}

async function fetchProductIds(
  clientId: string,
  apiKey: string,
): Promise<number[] | null> {
  // "ALL" возвращает все товары, кроме архивных — Ozon у нас выступает
  // как админка товаров, поэтому архивные/недоступные к покупке товары
  // тоже должны отображаться на сайте, их нужно запрашивать отдельно.
  const [active, archived] = await Promise.all([
    fetchProductIdsByVisibility("ALL", clientId, apiKey),
    fetchProductIdsByVisibility("ARCHIVED", clientId, apiKey),
  ]);

  if (active === null && archived === null) return null;

  const ids = new Set([...(active ?? []), ...(archived ?? [])]);
  return [...ids];
}

async function fetchProductDetails(
  productIds: number[],
  clientId: string,
  apiKey: string,
): Promise<OzonProductInfoV3[] | null> {
  const responseSchema = z.looseObject({
    items: z.array(ozonProductInfoV3Schema).optional(),
    result: z
      .looseObject({ items: z.array(ozonProductInfoV3Schema).optional() })
      .optional(),
  });
  const items: OzonProductInfoV3[] = [];

  for (const batch of chunks(productIds, PRODUCT_INFO_BATCH_SIZE)) {
    const res = await fetch(`${OZON_API_URL}/v3/product/info/list`, {
      signal: AbortSignal.timeout(6000),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Client-Id": clientId,
        "Api-Key": apiKey,
      },
      body: JSON.stringify({ product_id: batch }),
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      const text = await res.text();
      logger.warn("ozon.info.failed", { status: res.status, text });
      return null;
    }

    const parsed = responseSchema.safeParse(await res.json());
    if (!parsed.success) {
      logger.warn("ozon.info.validation_failed");
      return null;
    }
    items.push(...(parsed.data.items ?? parsed.data.result?.items ?? []));
  }

  return items;
}

type ProductAttributesItem = {
  id: number;
  attributes?: {
    id?: number;
    attribute_id?: number;
    values?: { value?: string }[];
  }[];
};

async function fetchProductAttributesByVisibility(
  visibility: "ALL" | "ARCHIVED",
  productIds: number[],
  clientId: string,
  apiKey: string,
): Promise<ProductAttributesItem[]> {
  const items: ProductAttributesItem[] = [];

  for (const batch of chunks(productIds, PRODUCT_ATTRIBUTES_BATCH_SIZE)) {
    const res = await fetch(`${OZON_API_URL}/v4/product/info/attributes`, {
      signal: AbortSignal.timeout(6000),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Client-Id": clientId,
        "Api-Key": apiKey,
      },
      body: JSON.stringify({
        filter: { product_id: batch, visibility },
        last_id: "",
        limit: PRODUCT_ATTRIBUTES_BATCH_SIZE,
        sort_by: "",
        sort_dir: "",
      }),
      next: { revalidate: 3600 },
    });

    if (!res.ok) return [];

    const data = await res.json();
    if (Array.isArray(data.result)) {
      items.push(...(data.result as ProductAttributesItem[]));
    }
  }

  return items;
}

async function fetchProductAttributes(
  productIds: number[],
  clientId: string,
  apiKey: string,
): Promise<Map<number, ExtractedAttributes>> {
  try {
    // Как и со списком товаров, "ALL" не включает архивные — запрашиваем
    // атрибуты обоими фильтрами, чтобы у архивных товаров тоже был материал/цвет/размеры.
    const [active, archived] = await Promise.all([
      fetchProductAttributesByVisibility("ALL", productIds, clientId, apiKey),
      fetchProductAttributesByVisibility(
        "ARCHIVED",
        productIds,
        clientId,
        apiKey,
      ),
    ]);

    const result = new Map<number, ExtractedAttributes>();
    for (const item of [...active, ...archived]) {
      result.set(item.id, extractAttributes(item.attributes ?? []));
    }
    return result;
  } catch {
    return new Map();
  }
}

// ─── Products ─────────────────────────────────────────────────────────────────

export interface OzonCatalogItem {
  info: OzonProductInfoV3;
  attrs?: ExtractedAttributes;
}

/** Товары Ozon в исходном виде — с поштучными остатками, до перевода в Product. */
export async function fetchOzonCatalog(): Promise<OzonCatalogItem[] | null> {
  const clientId = env.OZON_CLIENT_ID;
  const apiKey = env.OZON_API_KEY;

  if (!clientId || !apiKey) {
    return null;
  }

  try {
    const productIds = await fetchProductIds(clientId, apiKey);
    if (productIds === null) return null;
    if (productIds.length === 0) {
      return [];
    }

    const items = await fetchProductDetails(productIds, clientId, apiKey);
    if (!items) return null;
    if (items.length === 0) {
      return [];
    }

    const attrsMap = await fetchProductAttributes(productIds, clientId, apiKey);

    return items.map((info) => ({ info, attrs: attrsMap.get(info.id) }));
  } catch (error) {
    logger.error("ozon.fetch.error", error);
    return null;
  }
}
