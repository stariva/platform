import { blogPosts } from "@/lib/blog-data";
import { articlesJson, jsonHeaders } from "@/lib/llms";

export const runtime = "nodejs";

export function GET() {
  return Response.json(articlesJson(blogPosts), {
    headers: jsonHeaders(3600),
  });
}
