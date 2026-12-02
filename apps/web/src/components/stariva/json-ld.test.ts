import { expect, test } from "bun:test";
import { googleProductCategory, toJsonLd } from "./json-ld";

test("product category comes from Google's taxonomy, not our section names", () => {
  expect(googleProductCategory("clothes", "dresses")).toBe(
    "Apparel & Accessories > Clothing",
  );
  expect(googleProductCategory("interior", "lampshades")).toBe(
    "Home & Garden > Lighting Accessories > Lamp Shades",
  );
  expect(googleProductCategory("unknown", "unknown")).toBe(
    "Home & Garden > Decor",
  );
});

test("a review cannot close the JSON-LD script tag", () => {
  const json = toJsonLd({
    reviewBody: "Отлично!</script><script>alert(1)</script>",
  });
  expect(json).not.toContain("</script");
  expect(json).not.toContain("<");
  // Для поисковика это тот же текст
  expect(JSON.parse(json).reviewBody).toBe(
    "Отлично!</script><script>alert(1)</script>",
  );
});

test("item list offers carry the real availability and skip unknown status", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ItemListJsonLd } = await import("./json-ld");
  const html = renderToStaticMarkup(
    ItemListJsonLd({
      name: "Коллекция",
      url: "/c",
      items: [
        {
          name: "A",
          url: "/a",
          price: 108,
          currency: "RUB",
          availability: "BackOrder",
        },
        {
          name: "B",
          url: "/b",
          price: 108,
          currency: "RUB",
          availability: "OutOfStock",
        },
        { name: "C", url: "/c", price: 108, currency: "RUB" },
      ],
    }),
  );
  expect(html).toContain("https://schema.org/BackOrder");
  expect(html).toContain("https://schema.org/OutOfStock");
  expect(html).not.toContain("https://schema.org/InStock");
  expect(html.match(/"Offer"/g)?.length).toBe(2);
});
