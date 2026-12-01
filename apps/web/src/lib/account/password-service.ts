import { translateAuthError } from "@stariva/auth/errors";
import type { AccountServices } from "@stariva/web-api";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth/server";

/** Первый пароль для аккаунта, в который входили только по коду или ссылке. */
export const setPasswordService: AccountServices["setPassword"] = async (
  input,
  meta,
) => {
  try {
    await auth.api.setPassword({
      body: { newPassword: input.newPassword },
      headers: meta.headers,
    });
    return { status: "ok" };
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    if (error.statusCode === 401) return { status: "unauthorized" };
    const body = error.body as
      | { code?: unknown; message?: unknown }
      | undefined;
    return {
      status: "failed",
      statusCode: error.statusCode,
      message:
        translateAuthError({
          code: body?.code,
          message: body?.message,
          status: error.statusCode,
        }) || "Не удалось задать пароль. Попробуйте ещё раз.",
    };
  }
};
