import { llmsTxt, markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(llmsTxt(), {
    headers: markdownHeaders(3600),
  });
}
