import { staticMarkdownPages } from "@/app/_llm/static-pages";
import { blogPosts } from "@/lib/blog-data";
import { getProducts } from "@/lib/catalog/service";
import {
  llmsFullTxt,
  markdownHeaders,
  temporarilyUnavailable,
} from "@/lib/llms";
import { fetchPublishedWorkshops } from "@/lib/workshops/workshops-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = await getProducts().catch(() => null);
  const workshops = await fetchPublishedWorkshops();
  if (!products?.length || !workshops.length) {
    return temporarilyUnavailable("Catalogue temporarily unavailable");
  }
  return new Response(
    llmsFullTxt(
      products,
      workshops,
      blogPosts,
      Object.values(staticMarkdownPages).map((generate) => generate()),
    ),
    {
      headers: markdownHeaders(300),
    },
  );
}
