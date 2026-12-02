import { test } from "bun:test";
import assert from "node:assert/strict";
import {
  CATALOG_UNAVAILABLE_MARKER,
  runWarmCycle,
  WARM_PATHS,
} from "./warm-cache";

const noSleep = () => Promise.resolve();

function deps(overrides: {
  probe?: () => Promise<boolean>;
  pages?: Record<string, string | null>;
  onInvalidate?: () => void;
}) {
  const hits: string[] = [];
  return {
    hits,
    deps: {
      probe: overrides.probe ?? (async () => true),
      invalidate: async () => {
        overrides.onInvalidate?.();
      },
      hit: async (path: string) => {
        hits.push(path);
        if (overrides.pages && path in overrides.pages) {
          return overrides.pages[path] ?? null;
        }
        return "<html>ok</html>";
      },
      sleepFn: noSleep,
    },
  };
}

test("база недоступна — страницы не дёргаем, раунд неудачный", async () => {
  let invalidated = false;
  const { hits, deps: d } = deps({
    probe: async () => false,
    onInvalidate: () => {
      invalidated = true;
    },
  });
  const result = await runWarmCycle("http://x", d);
  assert.equal(result.catalogUp, false);
  assert.deepEqual(result.dirtyPaths, [...WARM_PATHS]);
  assert.equal(hits.length, 0);
  assert.equal(invalidated, false);
});

test("все страницы чистые — раунд успешный, инвалидация вызвана", async () => {
  let invalidated = false;
  const { hits, deps: d } = deps({
    onInvalidate: () => {
      invalidated = true;
    },
  });
  const result = await runWarmCycle("http://x", d);
  assert.equal(result.catalogUp, true);
  assert.deepEqual(result.dirtyPaths, []);
  assert.equal(invalidated, true);
  // каждый путь — два хита: поглощающий и контрольный
  assert.equal(hits.length, WARM_PATHS.length * 2);
});

test("маркер деградации в контрольном ответе — путь считается грязным", async () => {
  const { deps: d } = deps({
    pages: {
      "/novogodnie-ukrasheniya": `<span hidden ${CATALOG_UNAVAILABLE_MARKER}="">`,
    },
  });
  const result = await runWarmCycle("http://x", d);
  assert.deepEqual(result.dirtyPaths, ["/novogodnie-ukrasheniya"]);
});

test("хит упал с сетевой ошибкой — путь считается грязным", async () => {
  const { deps: d } = deps({
    pages: { "/obereg-2027": null },
  });
  const result = await runWarmCycle("http://x", d);
  assert.deepEqual(result.dirtyPaths, ["/obereg-2027"]);
});
