import { blogPosts } from "@/lib/blog-data";
import { blogIndexMarkdown, markdownHeaders } from "@/lib/llms";

export const runtime = "nodejs";

export function GET() {
  return new Response(blogIndexMarkdown(blogPosts), {
    headers: markdownHeaders(86400),
  });
}
