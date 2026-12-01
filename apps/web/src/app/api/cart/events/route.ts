import { type NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { cartEventSchema } from "@/lib/cart/event-log";
import { recordCartEventService } from "@/lib/cart/server-services";
import { readJsonBody } from "@/lib/read-json";
import { sameOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

// Сто строк корзины с названиями и ссылками на фото
const MAX_BODY_BYTES = 64 * 1024;

/** Legacy HTTP endpoint журнала корзины; браузер уже использует cart.recordEvent. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Чужой сайт" }, { status: 403 });
  }
  const parsed = cartEventSchema.safeParse(
    await readJsonBody(request, MAX_BODY_BYTES),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  // Сбой авторизации не должен терять событие: тогда оно просто гостевое
  const userId = (await getSession().catch(() => null))?.user.id ?? null;
  await recordCartEventService(parsed.data, {
    userId,
    headers: request.headers,
  });
  return new NextResponse(null, { status: 204 });
}
