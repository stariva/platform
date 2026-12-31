import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import {
  markdownHeaders,
  temporarilyUnavailable,
  workshopsIndexMarkdown,
} from "@/lib/llms";
import { fetchPublishedWorkshops } from "@/lib/workshops/workshops-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const workshops = await fetchPublishedWorkshops();
  if (!workshops.length) {
    return temporarilyUnavailable("Workshops temporarily unavailable");
  }
  return new Response(workshopsIndexMarkdown(workshops), {
    headers: markdownHeaders(300, "/workshops", isMarkdownNegotiation(request)),
  });
}
