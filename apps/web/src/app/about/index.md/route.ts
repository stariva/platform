import { aboutMarkdown } from "@/app/_llm/static-pages";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(aboutMarkdown(), {
    headers: markdownHeaders(86400, "/about", isMarkdownNegotiation(request)),
  });
}
