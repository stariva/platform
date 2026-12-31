import { b2bMarkdown } from "@/app/_llm/static-pages";
import { markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(b2bMarkdown(), {
    headers: markdownHeaders(3600, "/b2b"),
  });
}
