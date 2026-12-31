import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import {
  markdownHeaders,
  temporarilyUnavailable,
  workshopMarkdown,
} from "@/lib/llms";
import { getWorkshopBySlug } from "@/lib/workshops/workshops-db";

export const dynamic = "force-dynamic";

interface WorkshopMarkdownContext {
  params: Promise<{ slug: string }>;
}

export async function GET(
  request: Request,
  { params }: WorkshopMarkdownContext,
) {
  const { slug } = await params;
  const workshop = await getWorkshopBySlug(slug).catch(() => null);
  if (workshop === null) {
    return temporarilyUnavailable("Workshops temporarily unavailable");
  }
  if (!workshop) {
    return new Response("Workshop not found", { status: 404 });
  }
  return new Response(workshopMarkdown(workshop), {
    headers: markdownHeaders(
      300,
      `/workshops/${workshop.slug}`,
      isMarkdownNegotiation(request),
    ),
  });
}
