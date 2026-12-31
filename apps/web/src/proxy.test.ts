import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import {
  ATTRIBUTION_COOKIE,
  attributionFromRequest,
  UTM_KEYS,
} from "./lib/campaign-attribution";
import { proxy } from "./proxy";

test("proxy bounds encoded Unicode cookies and updates last on repeat visits", () => {
  for (const label of ["я", "界", "😀"]) {
    let cookie = "";
    for (const campaign of [label, "新"]) {
      const url = new URL(`https://stariva.ru/${"п".repeat(200)}`);
      for (const key of UTM_KEYS) {
        url.searchParams.set(key, campaign.repeat(120));
      }
      const response = proxy(
        new NextRequest(url, {
          headers: {
            cookie,
            referer: `https://${"a".repeat(60)}.example.com/`,
          },
        }),
      );
      const header = response.headers.get("set-cookie");
      assert.ok(header);
      const [pair] = header.split(";");
      assert.ok(pair);
      cookie = pair;
      assert.ok(cookie.startsWith(`${ATTRIBUTION_COOKIE}=`));
      assert.ok(Buffer.byteLength(cookie) <= 4096);
      const attribution = attributionFromRequest(
        new Request(url, { headers: { cookie } }),
      );
      assert.ok(attribution);
      for (const key of UTM_KEYS) {
        assert.ok(attribution.first[key]?.startsWith(label));
        assert.ok(attribution.last[key]?.startsWith(campaign));
      }
      assert.ok(attribution.first.at);
      assert.ok(attribution.last.at);
    }
  }
});

test("proxy remembers a visit from another site without UTM, but not own navigation", () => {
  const organic = proxy(
    new NextRequest("https://stariva.ru/elka-makrame", {
      headers: { referer: "https://www.google.com/" },
    }),
  );
  const [pair] = (organic.headers.get("set-cookie") ?? "").split(";");
  assert.ok(pair?.startsWith(`${ATTRIBUTION_COOKIE}=`));
  const attribution = attributionFromRequest(
    new Request("https://stariva.ru/", { headers: { cookie: pair ?? "" } }),
  );
  assert.equal(attribution?.first.referrer, "www.google.com");
  assert.equal(attribution?.first.utm_source, undefined);

  const internal = proxy(
    new NextRequest("https://stariva.ru/catalog", {
      headers: { referer: "https://stariva.ru/" },
    }),
  );
  assert.equal(internal.headers.get("set-cookie"), null);
});

test("proxy rewrites explicit markdown requests and leaves HTML requests alone", () => {
  const markdown = proxy(
    new NextRequest("https://stariva.ru/blog/test-post", {
      headers: { accept: "text/html, text/markdown;q=0.9" },
    }),
  );
  assert.equal(
    markdown.headers.get("x-middleware-rewrite"),
    "https://stariva.ru/blog/test-post/index.md",
  );
  assert.equal(markdown.headers.get("vary"), "Accept");
  assert.equal(
    markdown.headers.get("x-middleware-request-x-stariva-markdown-negotiation"),
    "1",
  );

  const html = proxy(
    new NextRequest("https://stariva.ru/blog/test-post", {
      headers: { accept: "text/html" },
    }),
  );
  assert.equal(html.headers.get("x-middleware-rewrite"), null);

  const post = proxy(
    new NextRequest("https://stariva.ru/blog/test-post", {
      method: "POST",
      headers: { accept: "text/markdown" },
    }),
  );
  assert.equal(post.headers.get("x-middleware-rewrite"), null);
});

test("proxy matcher skips own referer and accepts foreign hosts", async () => {
  const { config } = await import("./proxy");
  const entry = config.matcher.find(
    (item): item is Exclude<typeof item, string> =>
      typeof item !== "string" &&
      item.has?.some((has) => has.type === "header") === true,
  );
  const value =
    entry?.has?.[0] && "value" in entry.has[0] ? entry.has[0].value : "";
  const pattern = new RegExp(value ?? "");
  assert.ok(pattern.test("https://www.google.com/search?q=x"));
  assert.ok(pattern.test("https://notstariva.ru/"));
  assert.ok(!pattern.test("https://stariva.ru/catalog"));
  assert.ok(!pattern.test("https://www.stariva.ru/"));
  assert.ok(!pattern.test("https://stariva.ru:3000/"));
});
