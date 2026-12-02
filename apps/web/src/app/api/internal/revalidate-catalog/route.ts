import { revalidatePath } from "next/cache";
import {
  INTERNAL_REVALIDATE_TOKEN,
  WARM_PATHS,
} from "@/lib/catalog/warm-cache";

export const dynamic = "force-dynamic";

/**
 * Внутренняя on-demand инвалидация ISR-кэша каталога для самопрогрева пода
 * (см. lib/catalog/warm-cache.ts). Токен — случайный при старте процесса и
 * известен только ему, поэтому снаружи endpoint неотличим от несуществующего.
 *
 * revalidatePath нужен потому, что простой хит по «свежей» ISR-записи (внутри
 * окна revalidate от момента сборки) ревалидацию не запускает вообще — а
 * именно в этом окне под обычно стартует после выкатки.
 */
export function POST(request: Request) {
  if (
    request.headers.get("authorization") !==
    `Bearer ${INTERNAL_REVALIDATE_TOKEN}`
  ) {
    return new Response("Not found", { status: 404 });
  }
  for (const path of WARM_PATHS) {
    revalidatePath(path);
  }
  return Response.json({ revalidated: WARM_PATHS.length });
}
