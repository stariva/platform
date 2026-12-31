import { jsonHeaders, temporarilyUnavailable, workshopsJson } from "@/lib/llms";
import { fetchPublishedWorkshops } from "@/lib/workshops/workshops-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const workshops = await fetchPublishedWorkshops();
  if (!workshops.length) {
    return temporarilyUnavailable("Workshops temporarily unavailable");
  }
  return Response.json(workshopsJson(workshops), {
    headers: jsonHeaders(),
  });
}
