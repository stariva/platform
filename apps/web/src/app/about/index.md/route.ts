import { aboutMarkdown } from "@/app/_llm/static-pages";
import { markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(aboutMarkdown(), {
    headers: markdownHeaders(86400, "/about"),
  });
}
