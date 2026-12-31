import { designersMarkdown } from "@/app/_llm/static-pages";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(designersMarkdown(), {
    headers: markdownHeaders(
      3600,
      "/designers",
      isMarkdownNegotiation(request),
    ),
  });
}
