import { getProducts } from "@/lib/catalog/service";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import {
  catalogIndexMarkdown,
  markdownHeaders,
  temporarilyUnavailable,
} from "@/lib/llms";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const products = await getProducts().catch(() => null);
  if (!products?.length) {
    return temporarilyUnavailable("Catalogue temporarily unavailable");
  }
  return new Response(catalogIndexMarkdown(products), {
    headers: markdownHeaders(300, "/catalog", isMarkdownNegotiation(request)),
  });
}
