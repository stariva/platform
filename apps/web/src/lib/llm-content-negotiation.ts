const MARKDOWN_TYPES = new Set(["text/markdown", "text/x-markdown"]);

/**
 * Внутренний маркер rewrite из proxy. Пользователь может подделать его сам,
 * но единственный эффект — более строгий no-store для markdown, поэтому это
 * безопасно и не раскрывает дополнительные данные.
 */
export const MARKDOWN_NEGOTIATION_HEADER = "x-stariva-markdown-negotiation";

export function isMarkdownNegotiation(request: Request): boolean {
  return request.headers.get(MARKDOWN_NEGOTIATION_HEADER) === "1";
}

const EXACT_MARKDOWN_ROUTES = new Map([
  ["/", "/index.md"],
  ["/catalog", "/catalog/index.md"],
  ["/workshops", "/workshops/index.md"],
  ["/blog", "/blog/index.md"],
  ["/about", "/about/index.md"],
  ["/b2b", "/b2b/index.md"],
  ["/designers", "/designers/index.md"],
  ["/resort", "/resort/index.md"],
  ["/partners", "/partners/index.md"],
  ["/photoshoots", "/photoshoots/index.md"],
]);

/** true, если клиент действительно просит markdown (`q=0` означает отказ). */
export function acceptsMarkdown(accept: string | null): boolean {
  if (!accept) return false;
  return accept.split(",").some((part) => {
    const [type, ...parameters] = part.split(";");
    if (!type || !MARKDOWN_TYPES.has(type.trim().toLowerCase())) return false;
    const quality = parameters
      .map((parameter) => parameter.trim())
      .find((parameter) => parameter.startsWith("q="));
    if (!quality) return true;
    const value = Number.parseFloat(quality.slice(2));
    return Number.isFinite(value) && value > 0;
  });
}

function hasFileExtension(segment: string): boolean {
  return /\.[a-z0-9]+$/i.test(segment);
}

/**
 * URL чистой markdown-версии для страниц, где она действительно существует.
 * Неустановленные адреса не угадываем: rewrite в несуществующий endpoint хуже,
 * чем обычный HTML с alternate-ссылкой.
 */
export function markdownPathFor(pathname: string): string | null {
  const exact = EXACT_MARKDOWN_ROUTES.get(pathname);
  if (exact) return exact;
  if (pathname.endsWith(".md") || pathname.endsWith(".txt")) return null;

  const segments = pathname.split("/").filter(Boolean);
  const last = segments.at(-1);
  if (!last || hasFileExtension(last)) return null;

  if (segments[0] === "blog" && segments.length === 2) {
    return `${pathname}/index.md`;
  }
  if (segments[0] === "workshops" && segments.length === 2) {
    return `${pathname}/index.md`;
  }
  if (segments[0] === "catalog" && segments.length === 3) {
    return `${pathname}/index.md`;
  }
  return null;
}

export function markdownRewritePath(
  pathname: string,
  accept: string | null,
): string | null {
  return acceptsMarkdown(accept) ? markdownPathFor(pathname) : null;
}
