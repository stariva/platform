import { redeemWorkshopInputSchema } from "@stariva/web-api/contract";
import { type NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { redeemWorkshopService } from "@/lib/workshops/purchase-services";

export const runtime = "nodejs";

const bodySchema = redeemWorkshopInputSchema;

const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

/** Legacy HTTP endpoint активации кода; браузер уже использует workshops.redeem. */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Некорректный запрос", 400);

  const session = await getSession();
  const result = await redeemWorkshopService(parsed.data, {
    user: session?.user ?? null,
    headers: request.headers,
  });

  switch (result.status) {
    case "activated":
      return NextResponse.json({ ok: true, coursePath: result.coursePath });
    case "sent":
      return NextResponse.json({
        ok: true,
        email: result.email,
        title: result.title,
      });
    case "invalid_code":
      return error("В коде 6 цифр — проверьте, все ли на месте", 400);
    case "missing_email":
      return error("Укажите email — на него придёт доступ", 400);
    case "consent_required":
      return error("Нужно согласие на обработку персональных данных", 400);
    case "rate_limited":
      return error(
        "Слишком много неверных кодов. Попробуйте через час или напишите Ольге в чат заказа.",
        429,
      );
    case "not_found":
      return error("Такого кода нет. Сверьте цифры с сообщением Ольги.", 404);
    case "unavailable":
      return error(
        "Мастер-класс по этому коду сейчас недоступен. Напишите Ольге в чат заказа.",
        404,
      );
    case "used":
      return NextResponse.json(
        {
          error: result.message,
          ...(result.alreadyOwned ? { alreadyOwned: true } : { used: true }),
          ...(result.coursePath ? { coursePath: result.coursePath } : {}),
        },
        { status: 409 },
      );
  }
}
