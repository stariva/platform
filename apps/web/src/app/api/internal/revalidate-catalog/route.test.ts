import { mock, test } from "bun:test";
import assert from "node:assert/strict";
import { INTERNAL_REVALIDATE_TOKEN } from "@/lib/catalog/warm-cache";

const revalidatedPaths: string[] = [];
// Вне серверного контекста Next revalidatePath бросает — подменяем записью в список
mock.module("next/cache", () => ({
  revalidatePath: (path: string) => {
    revalidatedPaths.push(path);
  },
}));

const { POST } = await import("./route");

function request(authorization?: string): Request {
  return new Request("http://localhost/api/internal/revalidate-catalog", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

test("без токена — 404, как будто endpoint не существует", async () => {
  const response = await POST(request());
  assert.equal(response.status, 404);
});

test("с чужим токеном — 404", async () => {
  const response = await POST(request("Bearer wrong-token"));
  assert.equal(response.status, 404);
});

test("со своим токеном — все пути прогрева инвалидируются", async () => {
  revalidatedPaths.length = 0;
  const response = await POST(request(`Bearer ${INTERNAL_REVALIDATE_TOKEN}`));
  assert.equal(response.status, 200);
  assert.ok(revalidatedPaths.length > 0);
  assert.ok(revalidatedPaths.includes("/novogodnie-ukrasheniya"));
});
