import { getProducts } from "@/lib/catalog/service";
import { jsonHeaders, productsJson, temporarilyUnavailable } from "@/lib/llms";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = await getProducts().catch(() => null);
  if (!products?.length) {
    return temporarilyUnavailable("Catalogue temporarily unavailable");
  }
  return Response.json(productsJson(products), {
    headers: jsonHeaders(),
  });
}
