import { blogPosts } from "@/lib/blog-data";
import { blogIndexMarkdown, markdownHeaders } from "@/lib/llms";

export function GET() {
  return new Response(blogIndexMarkdown(blogPosts), {
    headers: markdownHeaders(86400, "/blog"),
  });
}
