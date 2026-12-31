import { photoshootsMarkdown } from "@/app/_llm/static-pages";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(photoshootsMarkdown(), {
    headers: markdownHeaders(
      86400,
      "/photoshoots",
      isMarkdownNegotiation(request),
    ),
  });
}
