import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { homeMarkdown, markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(homeMarkdown(), {
    headers: markdownHeaders(3600, "/", isMarkdownNegotiation(request)),
  });
}
