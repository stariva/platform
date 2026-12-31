import { test } from "bun:test";
import assert from "node:assert/strict";
import robots from "./robots";

test("AI crawler groups keep the same private-path restrictions as wildcard", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
  const wildcard = rules.find((rule) => rule.userAgent === "*");
  assert.ok(wildcard);
  const wildcardDisallow = Array.isArray(wildcard.disallow)
    ? wildcard.disallow
    : [wildcard.disallow];

  for (const agent of [
    "GPTBot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "ClaudeBot",
    "Claude-SearchBot",
    "Claude-User",
    "PerplexityBot",
    "Perplexity-User",
  ]) {
    const rule = rules.find((item) => item.userAgent === agent);
    assert.ok(rule, `missing robots group for ${agent}`);
    assert.equal(rule.allow, "/");
    const disallow = Array.isArray(rule.disallow)
      ? rule.disallow
      : [rule.disallow];
    assert.deepEqual(disallow, wildcardDisallow);
  }
});
