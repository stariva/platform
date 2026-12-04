import type { Product } from "@/lib/catalog/types";
import { newYearProductLeadTime, newYearSubcategoryFor } from "@/lib/new-year";

const MAX_DESCRIPTION = 160;

/** Заголовок без бренда: шаблон страницы дописывает « — Stariva». */
export function productMetaTitle(product: Product): string {
  return product.seoTitle?.trim() || `${product.name}, купить`;
}

export function productMetaDescription(product: Product): string {
  const custom = product.seoDescription?.trim();
  if (custom) return custom;

  // Набор покупатель плетёт сам — «ручная работа» обещала бы готовое изделие.
  // Новогодние фигурки печатаются, а не плетутся — не обещаем ручную работу.
  const seasonal = newYearSubcategoryFor(product);
  const tail = seasonal
    ? `Небьющиеся, печатаем за ${newYearProductLeadTime(product)}, доставка по России.`
    : product.subcategory === "kits"
      ? "Доставка по России."
      : "Ручная работа, доставка по России.";
  // Для сезонных товаров оставляем место для срока даже с длинным лидом.
  if (seasonal) {
    const lead = truncateDescription(
      product.shortDescription,
      MAX_DESCRIPTION - tail.length - 1,
    );
    return `${lead} ${tail}`;
  }
  return truncateDescription(
    `${product.shortDescription} ${tail}`,
    MAX_DESCRIPTION,
  );
}

function truncateDescription(text: string, limit: number): string {
  if (text.length <= limit) return text;
  // Обрезаем по границе слова, чтобы сниппет не заканчивался на полуслове
  return `${text.slice(0, limit - 1).replace(/\s+\S*$/, "")}…`;
}
