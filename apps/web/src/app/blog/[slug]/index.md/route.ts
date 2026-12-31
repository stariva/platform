import { getPostBySlug } from "@/lib/blog-data";
import { isMarkdownNegotiation } from "@/lib/llm-content-negotiation";
import { articleMarkdown, markdownHeaders } from "@/lib/llms";

interface ArticleMarkdownContext {
  params: Promise<{ slug: string }>;
}

export async function GET(
  request: Request,
  { params }: ArticleMarkdownContext,
) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) {
    return new Response("Article not found", { status: 404 });
  }
  return new Response(articleMarkdown(post), {
    headers: markdownHeaders(
      86400,
      `/blog/${post.slug}`,
      isMarkdownNegotiation(request),
    ),
  });
}
