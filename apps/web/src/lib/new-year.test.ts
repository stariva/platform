import { test } from "bun:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import type { Product } from "./catalog/types";
import {
  groupNewYearProducts,
  isNewYearProductPurchasable,
  isNewYearSubcategory,
  isYearObereg2027Slug,
  MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  newYearDisplayName,
  newYearFigurinesPerItem,
  newYearGiftBoxCapacity,
  newYearGiftBoxes,
  newYearGiftBoxMerchandising,
  newYearMinimumOrderMissing,
  newYearProductImage,
  newYearSetContents,
  newYearSetMerchandising,
  newYearSubcategoryFor,
  ornamentDetailForSlug,
  ornamentImage,
  ornamentMeaningForSlug,
  ornamentSets,
  ornamentSlug,
  ornaments,
  parseOrnamentParam,
  parseOrnamentsParam,
  pluralGiftBoxes,
  sharedNewYearOrnamentSpecs,
} from "./new-year";

const product = (overrides: Partial<Product>): Product => ({
  id: "product-1",
  slug: "product-1",
  name: "Товар",
  description: "",
  shortDescription: "",
  price: 1000,
  currency: "RUB",
  images: ["https://cdn.stariva.ru/products/photo.jpg"],
  category: "interior",
  subcategory: "planters",
  inStock: true,
  stockAvailable: 3,
  madeToOrder: false,
  ozonSku: 123456,
  ...overrides,
});

test("new year grouping uses database subcategories for arbitrary product slugs", () => {
  const ornament = product({
    id: "shar",
    slug: "kolokolchik-red",
    subcategory: "ornaments",
  });
  const set = product({
    id: "set",
    slug: "novogodniy-nabor-mini",
    subcategory: "ornament_sets",
  });
  const box = product({
    id: "box",
    slug: "podarochnaya-korobka-snezhinka",
    subcategory: "gift_boxes",
  });
  const other = product({
    id: "other",
    slug: "kashpo",
    subcategory: "planters",
  });

  assert.deepEqual(groupNewYearProducts([ornament, set, box, other]), {
    ornaments: [ornament],
    sets: [set],
    boxes: [box],
  });
});

test("new year grouping keeps legacy slugs working while products are recategorized", () => {
  const ornament = product({
    id: "legacy-ornament",
    slug: "novogodnee-ukrashenie-shar",
  });
  const set = product({
    id: "legacy-set",
    slug: "novogodniy-nabor-zimniy-uyut",
  });
  const box = product({
    id: "legacy-box",
    slug: "novogodnyaya-podarochnaya-korobka",
  });
  const other = product({
    id: "other",
    slug: "novogodnyaya-podarochnaya-korobka-kashpo",
  });
  const products = [ornament, set, box, other];

  const groups = groupNewYearProducts(products);
  assert.deepEqual(groups.ornaments, [ornament]);
  assert.deepEqual(groups.sets, [set]);
  assert.deepEqual(groups.boxes, [box]);
  assert.deepEqual(
    products.filter((p) => !newYearSubcategoryFor(p)),
    [other],
  );
});

test("new year image prefers the database photo and uses collection art only as a placeholder fallback", () => {
  const withPhoto = product({ slug: "novogodnee-ukrashenie-shar" });
  assert.equal(newYearProductImage(withPhoto), withPhoto.images[0]);

  const withoutPhoto = product({
    slug: "novogodnee-ukrashenie-shar",
    images: ["https://cdn.stariva.ru/site/images/catalog/placeholder.jpg"],
  });
  assert.equal(newYearProductImage(withoutPhoto), ornamentImage("shar"));

  const snowflakeWithoutPhoto = product({
    slug: "novogodnee-ukrashenie-snowflake",
    images: ["https://cdn.stariva.ru/site/images/catalog/placeholder.jpg"],
  });
  assert.equal(
    newYearProductImage(snowflakeWithoutPhoto),
    ornamentImage("snowflake"),
  );
});

test("new year image falls back to the placeholder for slugs matching Object.prototype keys", () => {
  for (const slug of [
    "constructor",
    "toString",
    "__proto__",
    "hasOwnProperty",
  ]) {
    assert.equal(
      newYearProductImage(product({ slug, images: [] })),
      "/placeholder.jpg",
    );
  }
});

test("ornament fallback art uses files that exist for every collection item", () => {
  for (const ornament of ornaments) {
    const image = ornamentImage(ornament.id);
    assert.equal(
      newYearProductImage(
        product({ slug: ornamentSlug(ornament.id), images: [] }),
      ),
      image,
    );
    assert.equal(
      existsSync(new URL(`../../public${image}`, import.meta.url)),
      true,
      ornament.id,
    );
  }
  assert.equal(ornamentImage("shar"), "/images/new-year/shar.png");
  assert.equal(ornamentImage("ptitsa"), "/images/new-year/ptitsa.png");
});

test("new year set merchandising resolves composition and honest separate-price savings", () => {
  const ids = [
    "snowflake",
    "varezhka",
    "bell",
    "kokoshnik",
    "house",
    "samovar",
    "bublik",
  ] as const;
  const ornaments = ids.map((id) =>
    product({ slug: ornamentSlug(id), price: 990 }),
  );
  const set = product({
    slug: "novogodniy-nabor-zimniy-uyut",
    price: 1100,
  });

  const merchandising = newYearSetMerchandising(set, ornaments);

  assert.deepEqual(
    merchandising.items.map((item) => item.id),
    [...ids],
  );
  assert.equal(merchandising.items[0]?.product, ornaments[0]);
  assert.equal(merchandising.separateTotal, 6930);
  assert.equal(merchandising.savings, 5830);
});

test("new year set merchandising hides comparison when composition pricing is incomplete", () => {
  const set = product({
    slug: "novogodniy-nabor-zimniy-uyut",
    price: 1100,
  });
  const incomplete = [product({ slug: ornamentSlug("snowflake"), price: 990 })];

  const merchandising = newYearSetMerchandising(set, incomplete);

  assert.equal(merchandising.items.length, 7);
  assert.equal(merchandising.separateTotal, undefined);
  assert.equal(merchandising.savings, undefined);
  assert.deepEqual(
    newYearSetMerchandising(set, []).definition?.name,
    "Зимний уют",
  );
  assert.equal(
    newYearSetMerchandising(product({ slug: "unknown-set" }), []).items.length,
    0,
  );
});

test("skazochniy terem set joins both sevens with honest savings", () => {
  const ornamentProducts = ornaments.map((item) =>
    product({ slug: ornamentSlug(item.id), price: 108 }),
  );
  const set = product({
    slug: "novogodniy-nabor-skazochniy-terem",
    price: 1188,
  });

  const merchandising = newYearSetMerchandising(set, ornamentProducts);

  assert.equal(merchandising.definition?.name, "Сказочный терем");
  assert.equal(merchandising.items.length, 14);
  assert.equal(merchandising.separateTotal, 1512);
  assert.equal(merchandising.savings, 324);
  const contents = newYearSetContents("novogodniy-nabor-skazochniy-terem");
  assert.equal(contents.length, 14);
  assert.ok(contents.some((item) => item.name === "Кокошник"));
  assert.ok(contents.some((item) => item.name === "Коза"));
  assert.ok(!contents.some((item) => item.name === "Звезда"));
  assert.equal(
    newYearFigurinesPerItem("novogodniy-nabor-skazochniy-terem"),
    14,
  );
});

test("winter forest set joins ten blue ornaments with honest savings and fallback art", () => {
  const ids = [
    "ptitsa",
    "ded-moroz",
    "olen",
    "elka",
    "lisichka",
    "mishka",
    "sova",
    "zayats",
    "snegovik",
    "belka",
  ] as const;
  const ornamentProducts = ids.map((id) =>
    product({ slug: ornamentSlug(id), price: 108 }),
  );
  const set = product({
    slug: "novogodniy-nabor-zimniy-les",
    price: 864,
    images: [],
  });

  const merchandising = newYearSetMerchandising(set, ornamentProducts);

  assert.equal(merchandising.definition?.name, "Зимний лес");
  assert.deepEqual(
    merchandising.items.map((item) => item.id),
    [...ids],
  );
  assert.equal(merchandising.separateTotal, 1080);
  assert.equal(merchandising.savings, 216);
  assert.equal(newYearFigurinesPerItem(set.slug), 10);
  assert.equal(
    newYearProductImage(set),
    "/images/new-year/winter-forest-set.png",
  );
  assert.equal(newYearSetContents(set.slug).length, 10);
});

test("gift box capacity follows the box size with a standard fallback", () => {
  assert.equal(newYearGiftBoxCapacity("novogodnyaya-podarochnaya-korobka"), 7);
  assert.equal(
    newYearGiftBoxCapacity("novogodnyaya-podarochnaya-korobka-na-14"),
    14,
  );
  assert.equal(newYearGiftBoxCapacity("unknown-box"), 7);
  assert.equal(
    newYearGiftBoxMerchandising("novogodnyaya-podarochnaya-korobka-na-14")
      .title,
    "Большой футляр на 14 фигурок",
  );
});

test("pluralGiftBoxes uses correct Russian box forms", () => {
  assert.equal(pluralGiftBoxes(1), "футляр");
  assert.equal(pluralGiftBoxes(2), "футляра");
  assert.equal(pluralGiftBoxes(3), "футляра");
  assert.equal(pluralGiftBoxes(5), "футляров");
  assert.equal(pluralGiftBoxes(11), "футляров");
  assert.equal(pluralGiftBoxes(21), "футляр");
});

test("seasonal subcategories are recognized for catalog routing", () => {
  assert.equal(isNewYearSubcategory("ornaments"), true);
  assert.equal(isNewYearSubcategory("ornament_sets"), true);
  assert.equal(isNewYearSubcategory("gift_boxes"), true);
  assert.equal(isNewYearSubcategory("planters"), false);
});

test("newYearDisplayName strips redundant prefix and uses canonical collection names", () => {
  assert.equal(
    newYearDisplayName({
      slug: "novogodnee-ukrashenie-shar",
      name: "Новогоднее украшение «Ёлочный шар»",
    }),
    "Ёлочный шар",
  );
  assert.equal(
    newYearDisplayName({
      slug: "novogodniy-nabor-zimniy-uyut",
      name: "Новогодний набор «Зимний уют»",
    }),
    "Набор «Зимний уют»",
  );
  assert.equal(
    newYearDisplayName({
      slug: "custom-ornament-slug",
      name: "Новогоднее украшение «Снегирь»",
    }),
    "Снегирь",
  );
});

test("isNewYearProductPurchasable checks madeToOrder RUB pricing", () => {
  assert.equal(
    isNewYearProductPurchasable(
      product({ madeToOrder: true, price: 108, currency: "RUB" }),
    ),
    true,
  );
  assert.equal(
    isNewYearProductPurchasable(
      product({ madeToOrder: false, price: 108, currency: "RUB" }),
    ),
    false,
  );
  assert.equal(isNewYearProductPurchasable(undefined), false);
});

test("sharedNewYearOrnamentSpecs extracts common ornament attributes and drops mixed ones", () => {
  assert.deepEqual(
    sharedNewYearOrnamentSpecs([
      product({
        dimensions: "8–10 см, подвес в комплекте",
        color: "Красный с молочным узором",
      }),
      product({
        dimensions: "8–10 см, подвес в комплекте",
        color: "Красный с молочным узором",
      }),
    ]),
    {
      dimensions: "8–10 см, подвес в комплекте",
      color: "Красный с молочным узором",
    },
  );

  assert.deepEqual(
    sharedNewYearOrnamentSpecs([
      product({
        dimensions: "8–10 см, подвес в комплекте",
        color: "Красный с молочным узором",
      }),
      product({
        dimensions: "8–10 см, подвес в комплекте",
        color: "Молочный с красным узором",
      }),
    ]),
    {
      dimensions: "8–10 см, подвес в комплекте",
      color: undefined,
    },
  );
});

test("every ornament and set provides a symbolic meaning and detail decoding", () => {
  for (const ornament of ornaments) {
    const slug = ornamentSlug(ornament.id);
    assert.ok(ornament.meaning.length > 0, ornament.id);
    assert.ok(ornament.detail.length > 0, ornament.id);
    assert.equal(ornamentMeaningForSlug(slug), ornament.meaning);
    assert.equal(ornamentDetailForSlug(slug), ornament.detail);
  }

  assert.equal(
    ornamentMeaningForSlug(ornamentSlug("petukh")),
    "Символ достатка и защиты дома от невзгод.",
  );
  assert.equal(
    ornamentMeaningForSlug(ornamentSlug("window")),
    "Хранитель семейного очага и уюта.",
  );
  assert.equal(
    ornamentMeaningForSlug(ornamentSlug("bublik")),
    "Символ круга жизни, изобилия и гостеприимства.",
  );
  assert.equal(
    ornamentMeaningForSlug(ornamentSlug("koza")),
    "Знак весёлого, щедрого года и лёгкой удачи.",
  );
  assert.equal(ornamentMeaningForSlug("unknown-ornament"), undefined);

  for (const set of ornamentSets) {
    assert.ok(set.meaning.length > 0, set.slug);
    assert.ok(set.description.length > 0, set.slug);
  }
});

test("parseOrnamentParam accepts catalog slugs and drops anything else", () => {
  const slug = ornamentSlug(ornaments[0].id);
  assert.equal(parseOrnamentParam(slug), slug);
  assert.equal(parseOrnamentParam(null), undefined);
  assert.equal(parseOrnamentParam(""), undefined);
  assert.equal(parseOrnamentParam("<script>"), undefined);
  assert.equal(parseOrnamentParam("Koza"), undefined);
  assert.equal(parseOrnamentParam("a".repeat(200)), "a".repeat(200));
  assert.equal(parseOrnamentParam("a".repeat(201)), undefined);
});

test("parseOrnamentsParam validates comma-separated slugs with zod", () => {
  const first = ornamentSlug(ornaments[0].id);
  const second = ornamentSlug(ornaments[1].id);
  assert.deepEqual(parseOrnamentsParam(`${first},${second}`), [first, second]);
  assert.deepEqual(parseOrnamentsParam(` ${first} , ${second} `), [
    first,
    second,
  ]);
  assert.deepEqual(parseOrnamentsParam(null), []);
  assert.deepEqual(parseOrnamentsParam(""), []);
  assert.deepEqual(parseOrnamentsParam(`${first},<script>`), []);
  assert.deepEqual(parseOrnamentsParam("Koza"), []);
  assert.deepEqual(parseOrnamentsParam(Array(33).fill(first).join(",")), []);
});

test("the 2027 year ornament is standalone but does not count as a small figurine", () => {
  const obereg = {
    productSlug: "novogodnee-ukrashenie-2027",
    quantity: 1,
  };

  assert.equal(isYearObereg2027Slug(obereg.productSlug), true);
  assert.equal(newYearFigurinesPerItem(obereg.productSlug), 0);
  assert.equal(newYearMinimumOrderMissing([obereg]), 0);
  assert.equal(
    newYearMinimumOrderMissing([
      obereg,
      {
        productSlug: ornamentSlug("shar"),
        quantity: 6,
        newYearFigurines: 1,
      },
    ]),
    1,
  );
  assert.equal(
    newYearMinimumOrderMissing([
      obereg,
      {
        productSlug: ornamentSlug("shar"),
        quantity: 7,
        newYearFigurines: 1,
      },
    ]),
    0,
  );
  assert.equal(
    newYearMinimumOrderMissing([
      obereg,
      { productSlug: newYearGiftBoxes[0].slug, quantity: 1 },
    ]),
    MIN_NEW_YEAR_ORNAMENT_QUANTITY,
  );
});

test("the 2027 year ornament has a seasonal fallback image and display name", () => {
  const obereg = product({
    slug: "novogodnee-ukrashenie-2027",
    subcategory: "ornaments",
    images: ["/placeholder.jpg"],
  });

  assert.equal(newYearProductImage(obereg), "/images/new-year/2027.png");
  assert.equal(newYearDisplayName(obereg), "Оберег 2027");
  assert.equal(newYearSubcategoryFor(obereg), "ornaments");
});
