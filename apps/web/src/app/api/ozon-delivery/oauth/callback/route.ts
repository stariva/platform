import { ozonFetch } from "@stariva/web-api/ozon-fetch";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/env";
import { getAdminSession } from "@/lib/auth/session";
import { persistOzonDeliveryRefreshToken } from "@/lib/ozon-delivery/auth";

export const runtime = "nodejs";

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.coerce.number().int().positive(),
  scope: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) => (Array.isArray(value) ? value.join(" ") : value)),
});

const callbackQuerySchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

/**
 * Принимает code от Ozon после того, как продавец подтвердил доступ на
 * странице авторизации (см. /api/ozon-delivery/oauth/authorize), и меняет
 * его на refresh_token. Актуальное значение хранится в БД и ротируется
 * автоматически; OZON_DELIVERY_REFRESH_TOKEN в env — только seed для пустой БД.
 */
export async function GET(request: NextRequest) {
  // Иначе любой продавец Ozon подменил бы токен магазина своим
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "Нет доступа" }, { status: 403 });
  }

  const parsedQuery = callbackQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!parsedQuery.success) {
    return NextResponse.json(
      { error: "Отсутствует code или state" },
      { status: 400 },
    );
  }
  const { code, state } = parsedQuery.data;

  const expectedState = request.cookies.get("ozon_delivery_oauth_state")?.value;
  if (!expectedState || expectedState !== state) {
    return NextResponse.json({ error: "Неверный state" }, { status: 400 });
  }
  if (
    !env.OZON_DELIVERY_CLIENT_ID ||
    !env.OZON_DELIVERY_CLIENT_SECRET ||
    !env.OZON_DELIVERY_REDIRECT_URI
  ) {
    return NextResponse.json(
      {
        error:
          "OZON_DELIVERY_CLIENT_ID / CLIENT_SECRET / REDIRECT_URI не заданы",
      },
      { status: 500 },
    );
  }

  const res = await ozonFetch("https://xapi.ozon.ru/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      client_id: env.OZON_DELIVERY_CLIENT_ID,
      client_secret: env.OZON_DELIVERY_CLIENT_SECRET,
      redirect_uri: env.OZON_DELIVERY_REDIRECT_URI,
      code,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return NextResponse.json(
      { error: `Ozon вернул ошибку ${res.status}`, detail },
      { status: 502 },
    );
  }

  const parsedToken = tokenResponseSchema.safeParse(await res.json());
  if (!parsedToken.success) {
    return NextResponse.json(
      {
        error: "Неожиданный формат ответа Ozon",
        detail: parsedToken.error.flatten(),
      },
      { status: 502 },
    );
  }
  const data = parsedToken.data;
  let persisted = true;
  try {
    await persistOzonDeliveryRefreshToken(data.refresh_token);
  } catch (error) {
    persisted = false;
    console.error(
      "[ozon-delivery/oauth/callback] Не удалось сохранить refresh_token в БД:",
      error,
    );
  }
  const response = NextResponse.json({
    message: persisted
      ? "refresh_token сохранён в базе и будет ротироваться автоматически. " +
        "OZON_DELIVERY_REFRESH_TOKEN в env нужен только как первоначальный seed для пустой БД."
      : "refresh_token получен, но не сохранился в базе. Сохраните его вручную: " +
        "после ротации Ozon старое значение станет недействительным.",
    persisted,
    refresh_token: data.refresh_token,
    scope: data.scope,
  });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Pragma", "no-cache");
  response.cookies.delete("ozon_delivery_oauth_state");
  return response;
}
