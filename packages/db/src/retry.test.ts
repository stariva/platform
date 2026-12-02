import { describe, expect, test } from "bun:test";
import { isTransientDbError, withDbRetry } from "./retry";

const noSleep = () => Promise.resolve();

describe("isTransientDbError", () => {
  test("node network error codes are transient", () => {
    for (const code of ["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EPIPE"]) {
      expect(isTransientDbError(Object.assign(new Error("x"), { code }))).toBe(
        true,
      );
    }
  });

  test("postgres shutdown/connection sqlstates are transient", () => {
    for (const code of ["57P01", "57P03", "08006", "53300"]) {
      expect(isTransientDbError(Object.assign(new Error("x"), { code }))).toBe(
        true,
      );
    }
  });

  test("typical driver messages are transient", () => {
    expect(
      isTransientDbError(new Error("Connection terminated unexpectedly")),
    ).toBe(true);
    expect(isTransientDbError(new Error("fetch failed"))).toBe(true);
    expect(isTransientDbError(new Error("connect ETIMEDOUT 1.2.3.4"))).toBe(
      true,
    );
  });

  test("undici cause chain is transient", () => {
    const cause = Object.assign(new Error("connect ECONNRESET"), {
      code: "ECONNRESET",
    });
    expect(isTransientDbError(new Error("fetch failed", { cause }))).toBe(true);
  });

  test("sql errors are not transient", () => {
    expect(
      isTransientDbError(
        Object.assign(new Error('relation "products" does not exist'), {
          code: "42P01",
        }),
      ),
    ).toBe(false);
    expect(isTransientDbError(new Error("syntax error at or near"))).toBe(
      false,
    );
    expect(isTransientDbError(null)).toBe(false);
    expect(isTransientDbError("string")).toBe(false);
  });
});

describe("withDbRetry", () => {
  test("returns the result without retrying on success", async () => {
    let calls = 0;
    const result = await withDbRetry(
      async () => {
        calls++;
        return 42;
      },
      { sleep: noSleep },
    );
    expect(result).toBe(42);
    expect(calls).toBe(1);
  });

  test("retries transient errors and eventually succeeds", async () => {
    let calls = 0;
    const result = await withDbRetry(
      async () => {
        calls++;
        if (calls < 3) {
          throw Object.assign(new Error("ECONNRESET"), { code: "ECONNRESET" });
        }
        return "ok";
      },
      { sleep: noSleep },
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
  });

  test("does not retry non-transient errors", async () => {
    let calls = 0;
    await expect(
      withDbRetry(
        async () => {
          calls++;
          throw Object.assign(new Error("no such table"), { code: "42P01" });
        },
        { sleep: noSleep },
      ),
    ).rejects.toThrow("no such table");
    expect(calls).toBe(1);
  });

  test("throws after exhausting attempts on persistent transient errors", async () => {
    let calls = 0;
    await expect(
      withDbRetry(
        async () => {
          calls++;
          throw Object.assign(new Error("ECONNREFUSED"), {
            code: "ECONNREFUSED",
          });
        },
        { attempts: 3, sleep: noSleep },
      ),
    ).rejects.toThrow("ECONNREFUSED");
    expect(calls).toBe(3);
  });
});
