import { test } from "bun:test";
import assert from "node:assert/strict";
import {
  acceptsMarkdown,
  isMarkdownNegotiation,
  MARKDOWN_NEGOTIATION_HEADER,
  markdownPathFor,
  markdownRewritePath,
} from "./llm-content-negotiation";

test("accepts markdown media types unless explicitly disabled", () => {
  assert.equal(acceptsMarkdown("text/markdown"), true);
  assert.equal(acceptsMarkdown("text/html, text/markdown;q=0.8"), true);
  assert.equal(acceptsMarkdown("text/markdown;q=0"), false);
  assert.equal(acceptsMarkdown("text/html, application/xhtml+xml"), false);
  assert.equal(acceptsMarkdown(null), false);
});

test("maps only existing markdown representations", () => {
  assert.equal(markdownPathFor("/"), "/index.md");
  assert.equal(markdownPathFor("/catalog"), "/catalog/index.md");
  assert.equal(
    markdownPathFor("/catalog/interior/lamp"),
    "/catalog/interior/lamp/index.md",
  );
  assert.equal(markdownPathFor("/catalog/interior"), null);
  assert.equal(
    markdownPathFor("/workshops/course"),
    "/workshops/course/index.md",
  );
  assert.equal(markdownPathFor("/blog/post"), "/blog/post/index.md");
  assert.equal(markdownPathFor("/about"), "/about/index.md");
  assert.equal(markdownPathFor("/b2b"), "/b2b/index.md");
  assert.equal(markdownPathFor("/designers"), "/designers/index.md");
  assert.equal(markdownPathFor("/resort"), "/resort/index.md");
  assert.equal(markdownPathFor("/partners"), "/partners/index.md");
  assert.equal(markdownPathFor("/photoshoots"), "/photoshoots/index.md");
  assert.equal(markdownPathFor("/blog/post/index.md"), null);
  assert.equal(markdownPathFor("/images/photo.jpg"), null);
});

test("rewrite requires a markdown accept header", () => {
  assert.equal(
    markdownRewritePath("/blog/post", "text/markdown"),
    "/blog/post/index.md",
  );
  assert.equal(markdownRewritePath("/blog/post", "text/html"), null);
});

test("internal negotiation marker is explicit", () => {
  assert.equal(
    isMarkdownNegotiation(
      new Request("https://stariva.ru/about/index.md", {
        headers: { [MARKDOWN_NEGOTIATION_HEADER]: "1" },
      }),
    ),
    true,
  );
  assert.equal(
    isMarkdownNegotiation(new Request("https://stariva.ru/about/index.md")),
    false,
  );
});
