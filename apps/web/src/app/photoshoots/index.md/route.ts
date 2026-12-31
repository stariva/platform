import { photoshootsMarkdown } from "@/app/_llm/static-pages";
import { markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(photoshootsMarkdown(), {
    headers: markdownHeaders(86400, "/photoshoots"),
  });
}
