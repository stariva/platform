import { expect, test } from "bun:test";
import { newYearSecondBoxDiscountKopecks } from "./new-year-second-box-offer";

const cozySet = {
  productSlug: "novogodniy-nabor-zimniy-uyut",
  quantity: 1,
  price: 490_000,
};
const fairySet = {
  productSlug: "novogodniy-nabor-russkaya-skazka",
  quantity: 1,
  price: 490_000,
};
const smallBox = {
  productSlug: "novogodnyaya-podarochnaya-korobka",
  quantity: 1,
  price: 120_000,
};
const largeBox = {
  productSlug: "novogodnyaya-podarochnaya-korobka-na-14",
  quantity: 1,
  price: 180_000,
};

test("two different seven-piece sets halve the second box", () => {
  expect(
    newYearSecondBoxDiscountKopecks([cozySet, fairySet, smallBox, largeBox]),
  ).toBe(60_000);
});

test("two identical sets and a quantity-two box line get the same discount", () => {
  expect(
    newYearSecondBoxDiscountKopecks([
      { ...cozySet, quantity: 2 },
      { ...smallBox, quantity: 2 },
    ]),
  ).toBe(60_000);
});

test("the fourteen-piece set is still one set", () => {
  expect(
    newYearSecondBoxDiscountKopecks([
      {
        productSlug: "novogodniy-nabor-skazochniy-terem",
        quantity: 1,
        price: 890_000,
      },
      { ...largeBox, quantity: 2 },
    ]),
  ).toBe(0);
  expect(
    newYearSecondBoxDiscountKopecks([
      {
        productSlug: "novogodniy-nabor-skazochniy-terem",
        quantity: 2,
        price: 890_000,
      },
      { ...largeBox, quantity: 2 },
    ]),
  ).toBe(90_000);
});

test("the first box is always full price and one set is not enough", () => {
  expect(newYearSecondBoxDiscountKopecks([cozySet, fairySet, smallBox])).toBe(
    0,
  );
  expect(
    newYearSecondBoxDiscountKopecks([cozySet, { ...smallBox, quantity: 2 }]),
  ).toBe(0);
});

test("several pairs discount several cheapest boxes", () => {
  expect(
    newYearSecondBoxDiscountKopecks([
      { ...cozySet, quantity: 2 },
      { ...fairySet, quantity: 2 },
      { ...smallBox, quantity: 2, price: 100_001 },
      { ...largeBox, quantity: 2 },
    ]),
  ).toBe(100_000);
});

test("catalog subcategories cover new seasonal products", () => {
  expect(
    newYearSecondBoxDiscountKopecks([
      {
        productSlug: "future-set",
        quantity: 2,
        price: 490_000,
        newYearSubcategory: "ornament_sets",
      },
      {
        productSlug: "future-box",
        quantity: 2,
        price: 140_000,
        newYearSubcategory: "gift_boxes",
      },
    ]),
  ).toBe(70_000);
});

test("loose ornaments are not gift sets", () => {
  expect(
    newYearSecondBoxDiscountKopecks([
      {
        productSlug: "novogodnee-ukrashenie-shar",
        quantity: 14,
        price: 70_000,
        newYearFigurines: 1,
      },
      { ...largeBox, quantity: 2 },
    ]),
  ).toBe(0);
});
