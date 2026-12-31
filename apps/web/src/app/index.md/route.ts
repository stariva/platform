import { homeMarkdown, markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(homeMarkdown(), {
    headers: markdownHeaders(3600, "/"),
  });
}
