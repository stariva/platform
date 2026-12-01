import { cartValidateInputSchema } from "@stariva/web-api/contract";
import { type NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { validateCart } from "@/lib/cart/server-services";

export const runtime = "nodejs";

const bodySchema = cartValidateInputSchema;

/**
 * Актуальные цена и остаток для товаров из корзины. Legacy HTTP endpoint:
 * браузер уже ходит в cart.validate через oRPC, маршрут оставлен для
 * совместимости и использует тот же сервис.
 */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const session = parsed.data.kitAccessMode ? null : await getSession();
  const result = await validateCart({
    ...parsed.data,
    userId: session?.user.id ?? null,
  });
  if (result.status === "unavailable") {
    return NextResponse.json(
      { error: "Каталог временно недоступен" },
      { status: 503 },
    );
  }
  return NextResponse.json(
    { lines: result.lines },
    { headers: { "Cache-Control": "no-store" } },
  );
}
