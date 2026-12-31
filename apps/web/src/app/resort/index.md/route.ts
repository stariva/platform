import { resortMarkdown } from "@/app/_llm/static-pages";
import { markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(resortMarkdown(), {
    headers: markdownHeaders(3600, "/resort"),
  });
}
