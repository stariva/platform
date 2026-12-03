import { expect, test } from "bun:test";
import { logger } from "./logger";

test("error log keeps the nested cause chain", () => {
  const original = console.error;
  let line = "";
  console.error = ((value: unknown) => {
    line = String(value);
  }) as typeof console.error;
  try {
    const cause = Object.assign(new Error("read ECONNRESET"), {
      code: "ECONNRESET",
    });
    logger.error(
      "db.failed",
      Object.assign(new Error("Failed query"), { cause }),
    );
  } finally {
    console.error = original;
  }

  const entry = JSON.parse(line) as {
    cause?: { message?: string; code?: string };
  };
  expect(entry.cause).toMatchObject({
    message: "read ECONNRESET",
    code: "ECONNRESET",
  });
});
