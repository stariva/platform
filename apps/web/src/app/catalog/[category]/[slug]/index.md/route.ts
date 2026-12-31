import { getProductBySlug } from "@/lib/catalog/service";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import {
  markdownHeaders,
  productMarkdown,
  temporarilyUnavailable,
} from "@/lib/llms";

export const dynamic = "force-dynamic";

interface ProductMarkdownContext {
  params: Promise<{ category: string; slug: string }>;
}

export async function GET(
  request: Request,
  { params }: ProductMarkdownContext,
) {
  const { category, slug } = await params;
  const product = await getProductBySlug(slug).catch(() => null);
  if (product === null) {
    return temporarilyUnavailable("Catalogue temporarily unavailable");
  }
  if (!product || product.category !== category) {
    return new Response("Product not found", { status: 404 });
  }
  return new Response(productMarkdown(product), {
    headers: markdownHeaders(
      300,
      `/catalog/${product.category}/${product.slug}`,
      isMarkdownNegotiation(request),
    ),
  });
}
