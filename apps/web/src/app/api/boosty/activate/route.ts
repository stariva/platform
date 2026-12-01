import { activateBoostyInputSchema } from "@stariva/web-api/contract";
import { NextResponse } from "next/server";
import { activateBoostyService } from "@/lib/workshops/purchase-services";

export const runtime = "nodejs";

const inputSchema = activateBoostyInputSchema;

/** Legacy HTTP endpoint активации Boosty; браузер уже использует workshops.activateBoosty. */
export async function POST(request: Request) {
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Укажите корректный email" },
      { status: 400 },
    );
  }

  const result = await activateBoostyService(parsed.data, {
    headers: request.headers,
  });
  if (result.status === "unavailable") {
    return NextResponse.json(
      {
        error:
          "Сервис временно недоступен. Попробуйте ещё раз через пару минут.",
      },
      { status: 503 },
    );
  }
  if (result.status === "rate_limited") {
    return NextResponse.json(
      {
        error:
          "Слишком много попыток активации. Попробуйте через час или напишите Ольге в чат заказа.",
      },
      { status: 429 },
    );
  }
  return NextResponse.json(
    result.queued ? { ok: true, queued: true } : { ok: true },
  );
}
