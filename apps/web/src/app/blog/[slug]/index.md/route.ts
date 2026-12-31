import { getPostBySlug } from "@/lib/blog-data";
import { articleMarkdown, markdownHeaders } from "@/lib/llms";

export const runtime = "nodejs";

interface ArticleMarkdownContext {
  params: Promise<{ slug: string }>;
}

export async function GET(
  _request: Request,
  { params }: ArticleMarkdownContext,
) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) {
    return new Response("Article not found", { status: 404 });
  }
  return new Response(articleMarkdown(post), {
    headers: markdownHeaders(86400),
  });
}
