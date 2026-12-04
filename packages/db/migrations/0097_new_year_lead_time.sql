-- Новогодние фигурки, наборы и футляры печатаются за 1–2 дня вместо 2–4.
-- Срок в строке товара показывают корзина и карточка, поэтому правим все
-- строки сезонных подкатегорий, включая те, где срок не задан (иначе витрина
-- показывала бы общий фолбэк 2–4 дня из made-to-order.ts).
-- Часть сезонных товаров лежит в legacy-подкатегории planters (витрина
-- распознаёт их по slug, см. newYearSubcategoryFor) — их тоже забираем по
-- префиксам slug, но остальные кашпо из planters не трогаем.
UPDATE "products" SET
	"lead_time_min_days" = 1,
	"lead_time_max_days" = 2
WHERE "subcategory" IN ('ornaments', 'ornament_sets', 'gift_boxes')
	OR "slug" LIKE 'novogodnee-ukrashenie-%'
	OR "slug" LIKE 'novogodniy-nabor-%'
	OR "slug" LIKE 'novogodnyaya-podarochnaya-korobka%';--> statement-breakpoint
-- В описаниях и seo-текстах срок зашит прозой — заменяем оба варианта тире.
UPDATE "products" SET
	"description" = replace(replace("description", '2–4 дня', '1–2 дня'), '2-4 дня', '1-2 дня'),
	"seo_description" = replace(replace("seo_description", '2–4 дня', '1–2 дня'), '2-4 дня', '1-2 дня')
WHERE (
		"subcategory" IN ('ornaments', 'ornament_sets', 'gift_boxes')
		OR "slug" LIKE 'novogodnee-ukrashenie-%'
		OR "slug" LIKE 'novogodniy-nabor-%'
		OR "slug" LIKE 'novogodnyaya-podarochnaya-korobka%'
	) AND (
		"description" LIKE '%2–4 дня%' OR "description" LIKE '%2-4 дня%'
		OR "seo_description" LIKE '%2–4 дня%' OR "seo_description" LIKE '%2-4 дня%'
	);
