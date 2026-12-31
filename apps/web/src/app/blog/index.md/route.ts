import { blogPosts } from "@/lib/blog-data";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { blogIndexMarkdown, markdownHeaders } from "@/lib/llms";

export function GET(request: Request) {
  return new Response(blogIndexMarkdown(blogPosts), {
    headers: markdownHeaders(86400, "/blog", isMarkdownNegotiation(request)),
  });
}
