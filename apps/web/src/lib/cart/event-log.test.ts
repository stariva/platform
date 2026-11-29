import { expect, test } from "bun:test";
import { leadMatchesOrder } from "./event-log";

test("черновик совпадает с заказом по телефону в любом формате", () => {
  expect(
    leadMatchesOrder(
      { contactPhone: "8 (999) 123-45-67", userId: null },
      { contactPhone: "+79991234567", userId: null },
    ),
  ).toBe(true);
});

test("черновик совпадает с заказом того же аккаунта", () => {
  expect(
    leadMatchesOrder(
      { contactPhone: "+79990000000", userId: "user-1" },
      { contactPhone: "+79991234567", userId: "user-1" },
    ),
  ).toBe(true);
});

test("чужой заказ черновик не закрывает", () => {
  expect(
    leadMatchesOrder(
      { contactPhone: "+79990000000", userId: null },
      { contactPhone: "+79991234567", userId: null },
    ),
  ).toBe(false);
  expect(
    leadMatchesOrder(
      { contactPhone: "+79990000000", userId: "user-1" },
      { contactPhone: "+79991234567", userId: "user-2" },
    ),
  ).toBe(false);
});
