import { type NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { saveCheckoutLeadService } from "@/lib/cart/server-services";
import { checkoutLeadSchema } from "@/lib/commerce/checkout-lead-log";
import { readJsonBody } from "@/lib/read-json";
import { sameOrigin } from "@/lib/same-origin";

export const runtime = "nodejs";

// Снимок корзины с названиями и ссылками на фото плюс контакты
const MAX_BODY_BYTES = 64 * 1024;

/** Legacy HTTP endpoint черновика чекаута; браузер уже использует checkout.saveLead. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Чужой сайт" }, { status: 403 });
  }
  const parsed = checkoutLeadSchema.safeParse(
    await readJsonBody(request, MAX_BODY_BYTES),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  // Сбой авторизации не должен терять лид: тогда он просто гостевой
  const userId = (await getSession().catch(() => null))?.user.id ?? null;
  await saveCheckoutLeadService(parsed.data, {
    userId,
    headers: request.headers,
  });
  return new NextResponse(null, { status: 204 });
}
