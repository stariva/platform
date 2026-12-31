import { resortMarkdown } from "@/app/_llm/static-pages";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(resortMarkdown(), {
    headers: markdownHeaders(3600, "/resort", isMarkdownNegotiation(request)),
  });
}
