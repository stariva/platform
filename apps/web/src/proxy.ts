import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import {
  ATTRIBUTION_COOKIE,
  ATTRIBUTION_MAX_AGE,
  addTouch,
  parseAttribution,
  serializeAttribution,
  touchFromUrl,
} from "@/lib/campaign-attribution";
import {
  acceptsMarkdown,
  MARKDOWN_NEGOTIATION_HEADER,
  markdownPathFor,
} from "@/lib/llm-content-negotiation";

/** Применяет защиту маршрутов и добавляет cookie UTM-атрибуции к ответу. */
export function proxy(request: NextRequest) {
  const response = preferMarkdown(request) ?? guard(request);
  return rememberCampaign(request, response);
}

/**
 * Content negotiation для LLM-клиентов: при явном Accept: text/markdown
 * отдаём существующее markdown-представление по тому же внешнему URL.
 */
function preferMarkdown(request: NextRequest): NextResponse | null {
  if (!["GET", "HEAD"].includes(request.method)) return null;
  if (!acceptsMarkdown(request.headers.get("accept"))) return null;
  const markdownPath = markdownPathFor(request.nextUrl.pathname);
  if (!markdownPath) return null;
  const url = request.nextUrl.clone();
  url.pathname = markdownPath;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(MARKDOWN_NEGOTIATION_HEADER, "1");
  const response = NextResponse.rewrite(url, {
    request: { headers: requestHeaders },
  });
  response.headers.append("Vary", "Accept");
  return response;
}

/**
 * Оптимистичная защита приватных маршрутов.
 *
 * Здесь проверяется только наличие cookie сессии (быстро, без обращения к БД).
 * Полноценная проверка сессии выполняется в layout раздела /account через
 * requireSession(). Это рекомендованный подход better-auth для Next.js.
 */
function guard(request: NextRequest) {
  if (
    ["INVALID_TOKEN", "EXPIRED_TOKEN"].includes(
      request.nextUrl.searchParams.get("error") ?? "",
    ) &&
    request.nextUrl.pathname !== "/sign-in"
  ) {
    const recovery = new URL("/sign-in", request.url);
    recovery.searchParams.set("error", "INVALID_TOKEN");
    return NextResponse.redirect(recovery);
  }
  if (!request.nextUrl.pathname.startsWith("/account"))
    return NextResponse.next();
  const sessionCookie = getSessionCookie(request);

  if (!sessionCookie) {
    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set(
      "callbackURL",
      request.nextUrl.pathname + request.nextUrl.search,
    );
    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

/** Заход по UTM-ссылке или с чужого сайта → first-party cookie для атрибуции заказа. */
function rememberCampaign(request: NextRequest, response: NextResponse) {
  if (request.method !== "GET") return response;
  const touch = touchFromUrl(request.nextUrl, request.headers.get("referer"));
  if (!touch) return response;
  const attribution = addTouch(
    parseAttribution(request.cookies.get(ATTRIBUTION_COOKIE)?.value),
    touch,
  );
  const value = serializeAttribution(attribution);
  if (!value) return response;
  response.cookies.set(ATTRIBUTION_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ATTRIBUTION_MAX_AGE,
  });
  return response;
}

export const config = {
  matcher: [
    "/account/:path*",
    "/",
    "/a",
    "/sign-in",
    "/blog/:path*",
    "/catalog/:path*",
    "/workshops/:path*",
    "/about",
    "/b2b",
    "/designers",
    "/resort",
    "/partners",
    "/photoshoots",
    // Любая страница, если в ссылке есть UTM-метка. Только литералы:
    // Next разбирает matcher статически, вычисленные значения игнорирует.
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      has: [{ type: "query", key: "utm_source" }],
    },
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      has: [{ type: "query", key: "utm_medium" }],
    },
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      has: [{ type: "query", key: "utm_campaign" }],
    },
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      has: [{ type: "query", key: "utm_content" }],
    },
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      has: [{ type: "query", key: "utm_term" }],
    },
    // Переход с чужого сайта без меток (поиск, соцсети): источник — Referer.
    // Свой домен отсеян здесь же, чтобы proxy не работал на каждом клике по сайту.
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      has: [
        {
          type: "header",
          key: "referer",
          value: "^https?://(?!(?:[^/]*\\.)?stariva\\.ru(?:[:/]|$)).+",
        },
      ],
    },
  ],
};
