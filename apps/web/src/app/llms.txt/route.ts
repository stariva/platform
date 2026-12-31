import { llmsTxt, markdownHeaders } from "@/lib/llms";

export const runtime = "nodejs";

export function GET() {
  return new Response(llmsTxt(), {
    headers: markdownHeaders(3600),
  });
}
