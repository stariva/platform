import { homeMarkdown, markdownHeaders } from "@/lib/llms";

export const runtime = "nodejs";

export function GET() {
  return new Response(homeMarkdown(), {
    headers: markdownHeaders(3600),
  });
}
