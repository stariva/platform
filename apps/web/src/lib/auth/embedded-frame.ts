/**
 * Вход из страницы, встроенной в чужой сайт (Telegram Web открывает миниапп
 * во фрейме web.telegram.org). Обычную cookie сессии (`SameSite=Lax`) браузер
 * во фрейме чужого сайта не сохраняет и не отправляет, поэтому для таких
 * запросов cookie better-auth выдаём разделёнными (CHIPS): `SameSite=None;
 * Secure; Partitioned`. Такая cookie живёт только внутри фрейма на этом
 * верхнем сайте и не видна ни самому stariva.ru, ни другим сайтам — глобальные
 * настройки cookie сайта не меняются, cookie остаётся HttpOnly.
 */

/** Заголовок запроса к /api/auth из фрейма чужого сайта. */
export const EMBEDDED_FRAME_HEADER = "x-stariva-embedded";

const AUTH_COOKIE_NAME = /^(?:__Secure-|__Host-)?better-auth\./;
const REPLACED_ATTRIBUTE = /^(?:samesite|secure|partitioned)\s*(?:=|$)/i;

function isAuthCookie(setCookie: string): boolean {
  return AUTH_COOKIE_NAME.test(setCookie.trimStart());
}

/** Делает из Set-Cookie разделённую cookie для фрейма. */
export function partitionSetCookie(setCookie: string): string {
  const [pair = "", ...attributes] = setCookie
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
  const kept = attributes.filter((part) => !REPLACED_ATTRIBUTE.test(part));
  return [pair, ...kept, "Secure", "SameSite=None", "Partitioned"].join("; ");
}

/**
 * Ответ better-auth на запрос из фрейма: его cookie сессии — разделённые.
 * Остальные запросы и чужие cookie не трогаем.
 */
export function withEmbeddedFrameCookies(
  request: Request,
  response: Response,
): Response {
  if (request.headers.get(EMBEDDED_FRAME_HEADER) !== "1") return response;
  const cookies = response.headers.getSetCookie();
  if (!cookies.some(isAuthCookie)) return response;
  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  for (const cookie of cookies) {
    headers.append(
      "set-cookie",
      isAuthCookie(cookie) ? partitionSetCookie(cookie) : cookie,
    );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
