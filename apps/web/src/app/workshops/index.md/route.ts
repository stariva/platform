import {
  markdownHeaders,
  temporarilyUnavailable,
  workshopsIndexMarkdown,
} from "@/lib/llms";
import { fetchPublishedWorkshops } from "@/lib/workshops/workshops-db";

export const runtime = "nodejs";

export async function GET() {
  const workshops = await fetchPublishedWorkshops();
  if (!workshops.length) {
    return temporarilyUnavailable("Workshops temporarily unavailable");
  }
  return new Response(workshopsIndexMarkdown(workshops), {
    headers: markdownHeaders(),
  });
}
