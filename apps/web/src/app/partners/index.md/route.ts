import { partnersMarkdown } from "@/app/_llm/static-pages";
import { markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(partnersMarkdown(), {
    headers: markdownHeaders(3600, "/partners"),
  });
}
