/**
 * Заводит большой сезонный сувенир «Оберег 2027» в каталог.
 *
 *   bun run seed:obereg-2027
 *
 * Идемпотентно: повторный запуск обновляет витринные поля товара, но не меняет
 * его slug и не трогает остальные товары. Цена указана в копейках.
 */
import { db, products } from "@stariva/db";
import { YEAR_OBEREG_2027_SLUG } from "../lib/new-year";

const row = {
  slug: YEAR_OBEREG_2027_SLUG,
  name: "Оберег 2027. Год Красной Козы",
  description: `<p>Большая горизонтальная ёлочная подвеска «2027» с козочкой внутри нуля — самостоятельный сувенир наступающего года, а не часть маленького набора.</p><p>Подходит для ёлки, двери, окна или подарка. В комплекте — подвес и карточка со смыслом. Можно купить отдельно; при заказе вместе с новогодним набором скидка посчитается в корзине автоматически.</p>`,
  category: "interior" as const,
  subcategory: "ornaments" as const,
  status: "published" as const,
  price: 99_000,
  // Админка принимает только абсолютные URL фото; без фото витрина покажет локальный эскиз.
  images: [] as string[],
  color: "Красный с молочным орнаментом",
  dimensions: "160 × 73 мм",
  careInstructions:
    "Протирать мягкой сухой или слегка влажной тканью. Не ронять на твёрдую поверхность и не гнуть.",
  bestFor:
    "главный сувенир года, подарок семье, учителю, коллегам и тем, кто собирает ежегодную коллекцию",
  highlights: [
    "Крупный сувенир года, а не маленькая фигурка набора",
    "Красная Коза — символ 2027 года — внутри нуля",
    "Скидка 25% при добавлении к новогоднему набору, 50% — 6 декабря",
  ],
  madeToOrder: true,
  leadTimeMinDays: 2,
  leadTimeMaxDays: 4,
  stockAvailable: 0,
  sellOnOzon: false,
  featured: false,
  sortOrder: -10,
  seoTitle: "Оберег 2027 — большая подвеска с Красной Козой | Stariva",
  seoDescription:
    "Большой новогодний оберег «2027» с козочкой внутри нуля: сувенир года для ёлки, дома и подарка. Изготовим за 2–4 дня, доставка Ozon.",
};

await db
  .insert(products)
  .values(row)
  .onConflictDoUpdate({
    target: products.slug,
    set: {
      name: row.name,
      description: row.description,
      category: row.category,
      subcategory: row.subcategory,
      status: row.status,
      price: row.price,
      color: row.color,
      dimensions: row.dimensions,
      careInstructions: row.careInstructions,
      bestFor: row.bestFor,
      highlights: row.highlights,
      madeToOrder: row.madeToOrder,
      leadTimeMinDays: row.leadTimeMinDays,
      leadTimeMaxDays: row.leadTimeMaxDays,
      stockAvailable: row.stockAvailable,
      sellOnOzon: row.sellOnOzon,
      featured: row.featured,
      sortOrder: row.sortOrder,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
    },
  });

console.log(`Готово: ${row.slug}, цена ${row.price / 100} ₽`);
process.exit(0);
