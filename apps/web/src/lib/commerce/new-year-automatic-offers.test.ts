import { expect, test } from "bun:test";
import {
  newYearAutomaticDiscounts,
  newYearObereg2027DiscountKopecks,
  newYearQualifyingFigurines,
} from "./new-year-automatic-offers";

const ornament = {
  productSlug: "novogodnee-ukrashenie-shar",
  quantity: 7,
  price: 49_000,
  newYearFigurines: 1,
};
const terem = {
  productSlug: "novogodniy-nabor-skazochniy-terem",
  quantity: 1,
  price: 890_000,
};
const obereg = {
  productSlug: "novogodnee-ukrashenie-2027",
  quantity: 1,
  price: 99_000,
};

test("the 2027 ornament itself is not a qualifying small figurine", () => {
  expect(newYearQualifyingFigurines([obereg])).toBe(0);
  expect(newYearObereg2027DiscountKopecks([obereg])).toBe(0);
});

test("seven small figurines give 25% off the first 2027 ornament", () => {
  expect(newYearObereg2027DiscountKopecks([ornament, obereg])).toBe(24_750);
});

test("on the Advent goat day the 2027 ornament discount rises to 50%", () => {
  const goatDay = new Date(Date.UTC(2026, 11, 6, 12));
  const nextDay = new Date(Date.UTC(2026, 11, 7, 12));

  expect(newYearObereg2027DiscountKopecks([ornament, obereg], goatDay)).toBe(
    49_500,
  );
  expect(newYearObereg2027DiscountKopecks([ornament, obereg], nextDay)).toBe(
    24_750,
  );
});

test("fourteen small figurines make the first 2027 ornament a gift", () => {
  expect(newYearObereg2027DiscountKopecks([terem, obereg])).toBe(99_000);
  expect(
    newYearObereg2027DiscountKopecks([
      { ...ornament, quantity: 14 },
      { ...obereg, quantity: 3 },
    ]),
  ).toBe(99_000);
});

test("automatic totals combine the second-box offer and the 2027 ornament offer", () => {
  const discounts = newYearAutomaticDiscounts([
    {
      productSlug: "future-set",
      quantity: 2,
      price: 490_000,
      newYearSubcategory: "ornament_sets",
      newYearFigurines: 7,
    },
    {
      productSlug: "future-box",
      quantity: 2,
      price: 140_000,
      newYearSubcategory: "gift_boxes",
    },
    obereg,
  ]);

  expect(discounts.secondBoxKopecks).toBe(70_000);
  expect(discounts.obereg2027Kopecks).toBe(99_000);
  expect(discounts.totalKopecks).toBe(169_000);
});
