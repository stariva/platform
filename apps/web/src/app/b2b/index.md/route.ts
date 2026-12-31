import { b2bMarkdown } from "@/app/_llm/static-pages";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(b2bMarkdown(), {
    headers: markdownHeaders(3600, "/b2b", isMarkdownNegotiation(request)),
  });
}
