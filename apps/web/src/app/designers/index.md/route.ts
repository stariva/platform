import { designersMarkdown } from "@/app/_llm/static-pages";
import { markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(designersMarkdown(), {
    headers: markdownHeaders(3600, "/designers"),
  });
}
