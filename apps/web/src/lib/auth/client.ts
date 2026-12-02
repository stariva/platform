"use client";

import { russifyAuthErrorResponse } from "@stariva/auth/errors";
import { emailOTPClient, magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { EMBEDDED_FRAME_HEADER, isEmbeddedFrame } from "./embedded-frame";

/**
 * Клиент better-auth для использования в браузере.
 *
 * baseURL не указываем — клиент работает с тем же origin, что и приложение.
 * Ошибки сервера переводятся на русский (см. russifyAuthErrorResponse).
 * Во фрейме (Telegram Web) каждый запрос, включая фоновые `get-session`,
 * помечается заголовком фрейма — вход и продление выдают разделённую cookie.
 */
export const authClient = createAuthClient({
  plugins: [emailOTPClient(), magicLinkClient()],
  fetchOptions: {
    onRequest: (context) => {
      if (isEmbeddedFrame()) context.headers.set(EMBEDDED_FRAME_HEADER, "1");
    },
    onResponse: russifyAuthErrorResponse,
  },
});

export const { signIn, signOut, useSession } = authClient;
