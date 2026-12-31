import { partnersMarkdown } from "@/app/_llm/static-pages";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(partnersMarkdown(), {
    headers: markdownHeaders(3600, "/partners", isMarkdownNegotiation(request)),
  });
}
