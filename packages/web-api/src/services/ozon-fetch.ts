/**
 * fetch для API Ozon с поддержкой testcookie — антибот-проверки перед
 * хостами ozon.ru, задокументированной как часть протокола: на запрос
 * отвечают редиректом (302/307) с Set-Cookie и Location на тот же путь
 * с параметром `__rr`; запрос надо повторить, вернув выставленные куки и
 * сохранив метод и тело (встроенное следование редиректов превратило бы
 * POST в GET и не вернуло бы куки). Без обработки любой запрос внезапно
 * превращается в 307 — в зависимости от репутации IP и настроек защиты,
 * а не от корректности интеграции. В prod это уже ловила интеграция
 * Ozon Доставки для бизнеса (apps/web/src/lib/ozon-business-delivery).
 *
 * Куки живут долго (наблюдавшийся __Secure-ETC — год), поэтому jar общий
 * для процесса и хранится по хостам: проверка проходится один раз, а не
 * на каждый запрос. С токеном и телом идём только в пределах исходного
 * origin. Если крайний ответ — всё ещё редирект, возвращаем его как есть:
 * вызывающий код обработает как не-ok.
 */
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 4;
const SELLER_API_HOST = "api-seller.ozon.ru";
const SELLER_API_MIN_INTERVAL_MS = 100;

const cookies = new Map<string, Map<string, string>>();
let sellerApiRateChain: Promise<void> = Promise.resolve();
let sellerApiNextAt = 0;

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timeout = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function throttleSellerApi(
  host: string,
  signal?: AbortSignal | null,
): Promise<void> {
  if (host !== SELLER_API_HOST) return;
  const slot = sellerApiRateChain.then(() => {
    const now = Date.now();
    const at = Math.max(now, sellerApiNextAt);
    sellerApiNextAt = at + SELLER_API_MIN_INTERVAL_MS;
    return at;
  });
  sellerApiRateChain = slot.then(
    () => undefined,
    () => undefined,
  );
  const at = await slot;
  await sleep(at - Date.now(), signal);
}

function cookieHeader(host: string): string | undefined {
  const jar = cookies.get(host);
  if (!jar?.size) return undefined;
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

function rememberCookies(host: string, res: Response): void {
  const jar = cookies.get(host) ?? new Map<string, string>();
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(";", 1)[0] ?? "";
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
  cookies.set(host, jar);
}

export async function ozonFetch(
  url: string,
  init: RequestInit,
): Promise<Response> {
  const origin = new URL(url).origin;
  let current = url;

  for (let hop = 0; ; hop++) {
    const host = new URL(current).host;
    const headers = new Headers(init.headers);
    const cookie = cookieHeader(host);
    if (cookie) headers.set("cookie", cookie);
    await throttleSellerApi(host, init.signal);
    const res = await fetch(current, { ...init, headers, redirect: "manual" });
    rememberCookies(host, res);
    if (!REDIRECT_STATUSES.has(res.status)) return res;

    const location = res.headers.get("location");
    const next = location ? new URL(location, current) : null;
    // Тело редиректа не нужно, но сокет переиспользуется только после чтения
    await res.arrayBuffer().catch(() => {});
    if (!next || next.origin !== origin || hop >= MAX_REDIRECTS) return res;
    current = next.toString();
  }
}
