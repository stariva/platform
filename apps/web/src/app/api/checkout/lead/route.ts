import { type NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { attributionFromRequest } from "@/lib/campaign-attribution";
import {
  checkoutLeadSchema,
  recordCheckoutLead,
} from "@/lib/commerce/checkout-lead-log";
import { readJsonBody } from "@/lib/read-json";
import { sameOrigin } from "@/lib/same-origin";
import { collectVisitor } from "@/lib/visitor";

export const runtime = "nodejs";

// Снимок корзины с названиями и ссылками на фото плюс контакты
const MAX_BODY_BYTES = 64 * 1024;

/**
 * Черновик оформления заказа для админки: браузер присылает контакты и состав
 * после шагов чекаута (lib/checkout/lead.ts), чтобы мастер могла работать с
 * теми, кто не дошёл до оплаты. Без авторизации — чекаут есть и у гостей;
 * если посетитель вошёл, лид привязывается к аккаунту. Боты не пишутся.
 * Согласие на обработку ПДн покупатель даёт в форме контактов до первой
 * отправки — без него шаг «Контакты» не пройти.
 */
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

  const visitor = await collectVisitor(request);
  if (visitor.device !== "bot") {
    // Сбой авторизации не должен терять лид: тогда он просто гостевой
    const userId = (await getSession().catch(() => null))?.user.id ?? null;
    await recordCheckoutLead(parsed.data, {
      userId,
      visitor,
      attribution: attributionFromRequest(request),
    });
  }
  return new NextResponse(null, { status: 204 });
}
