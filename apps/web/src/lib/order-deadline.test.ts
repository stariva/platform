import { describe, expect, test } from "bun:test";
import { isOrderDeadlinePassed } from "./order-deadline";

describe("isOrderDeadlinePassed", () => {
  test("срок открыт до конца 20 декабря по Москве", () => {
    expect(isOrderDeadlinePassed(new Date("2026-12-01T12:00:00+03:00"))).toBe(
      false,
    );
    expect(isOrderDeadlinePassed(new Date("2026-12-20T23:59:59+03:00"))).toBe(
      false,
    );
  });

  test("срок закрыт с 21 декабря и не открывается после Нового года", () => {
    expect(isOrderDeadlinePassed(new Date("2026-12-21T00:00:00+03:00"))).toBe(
      true,
    );
    expect(isOrderDeadlinePassed(new Date("2027-01-01T00:00:00+03:00"))).toBe(
      true,
    );
  });
});
