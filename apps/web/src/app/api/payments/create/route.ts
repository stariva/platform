import { createWorkshopPaymentInputSchema } from "@stariva/web-api/contract";
import { type NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { createWorkshopPaymentService } from "@/lib/workshops/purchase-services";

export const runtime = "nodejs";

/**
 * Гость платит без регистрации: email обязателен (на него придут доступ и
 * напоминания), как и отдельное согласие на обработку ПДн (ст. 9 152-ФЗ).
 */
const bodySchema = createWorkshopPaymentInputSchema;

function withPaymentCookies(response: NextResponse, resHeaders: Headers) {
  for (const cookie of resHeaders.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
}

/** Legacy HTTP endpoint оплаты мастер-класса; браузер уже использует workshops.createPayment. */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const input = parsed.data;
  const session = await getSession();
  const resHeaders = new Headers();
  const result = await createWorkshopPaymentService(input, {
    user: session?.user ?? null,
    headers: request.headers,
    resHeaders,
  });

  switch (result.status) {
    case "free":
      return NextResponse.json({
        free: true,
        emailSent: result.emailSent,
      });
    case "payment":
      return withPaymentCookies(
        NextResponse.json(
          input.provider === "boosty"
            ? { confirmationUrl: result.confirmationUrl }
            : {
                confirmationUrl: result.confirmationUrl,
                orderId: result.orderId,
              },
        ),
        resHeaders,
      );
    case "missing_email":
      return NextResponse.json(
        { error: "Укажите email — на него придёт доступ" },
        { status: 400 },
      );
    case "consent_required":
      return NextResponse.json(
        { error: "Нужно согласие на обработку персональных данных" },
        { status: 400 },
      );
    case "workshop_not_found":
      return NextResponse.json(
        { error: "Мастер-класс не найден" },
        { status: 404 },
      );
    case "bundle_not_found":
      return NextResponse.json({ error: "Комбо не найдено" }, { status: 404 });
    case "already_owned":
      return NextResponse.json(
        { error: result.message, alreadyOwned: true },
        { status: 409 },
      );
    case "boosty_unavailable":
      return NextResponse.json(
        { error: "Оплата через Boosty недоступна" },
        { status: 400 },
      );
    case "payments_unavailable":
      return NextResponse.json(
        { error: "Приём платежей временно недоступен" },
        { status: 503 },
      );
    case "payment_link_missing":
      return NextResponse.json(
        { error: "Не удалось получить ссылку на оплату" },
        { status: 502 },
      );
    case "payment_failed":
      return NextResponse.json(
        { error: "Не удалось создать платёж. Попробуйте позже." },
        { status: 502 },
      );
  }
}
