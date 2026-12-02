import { setPasswordInputSchema } from "@stariva/web-api/contract";
import { type NextRequest, NextResponse } from "next/server";
import { setPasswordService } from "@/lib/account/password-service";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password-strength";

export const runtime = "nodejs";

const bodySchema = setPasswordInputSchema;

/** Legacy HTTP endpoint первого пароля; браузер уже использует account.setPassword. */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: `Пароль должен быть не короче ${PASSWORD_MIN_LENGTH} символов` },
      { status: 400 },
    );
  }
  const result = await setPasswordService(parsed.data, {
    headers: request.headers,
  });
  if (result.status === "failed") {
    return NextResponse.json(
      { error: result.message },
      { status: result.statusCode ?? 400 },
    );
  }
  if (result.status === "unauthorized") {
    return NextResponse.json({ error: "Требуется вход" }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
