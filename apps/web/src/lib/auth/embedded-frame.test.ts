import { expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { emailOTP } from "better-auth/plugins";
import {
  EMBEDDED_FRAME_HEADER,
  partitionSetCookie,
  withEmbeddedFrameCookies,
} from "./embedded-frame";

function authResponse() {
  const headers = new Headers({ "content-type": "application/json" });
  headers.append(
    "set-cookie",
    "__Secure-better-auth.session_token=abc.sig; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax",
  );
  headers.append("set-cookie", "other=1; Path=/; SameSite=Lax");
  return new Response("{}", { status: 200, headers });
}

test("cookie сессии из фрейма становится разделённой и остаётся HttpOnly", () => {
  expect(
    partitionSetCookie(
      "better-auth.session_token=abc.sig; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax",
    ),
  ).toBe(
    "better-auth.session_token=abc.sig; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=None; Partitioned",
  );
});

test("ответ на запрос из фрейма: меняются только cookie better-auth", () => {
  const request = new Request("https://stariva.ru/api/auth/sign-in/email-otp", {
    method: "POST",
    headers: { [EMBEDDED_FRAME_HEADER]: "1" },
  });
  const cookies = withEmbeddedFrameCookies(
    request,
    authResponse(),
  ).headers.getSetCookie();
  expect(cookies).toEqual([
    "__Secure-better-auth.session_token=abc.sig; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=None; Partitioned",
    "other=1; Path=/; SameSite=Lax",
  ]);
});

test("обычный запрос сайта получает cookie без изменений", () => {
  const request = new Request("https://stariva.ru/api/auth/sign-in/email-otp", {
    method: "POST",
  });
  const response = authResponse();
  expect(withEmbeddedFrameCookies(request, response)).toBe(response);
});

test("вход по коду из фрейма: настоящий better-auth выдаёт разделённую cookie, и она работает", async () => {
  const site = "https://stariva.ru";
  const codes = new Map<string, string>();
  const auth = betterAuth({
    baseURL: site,
    secret: "t".repeat(40),
    database: memoryAdapter({
      user: [
        {
          id: "u1",
          email: "olga@example.ru",
          name: "Ольга",
          emailVerified: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      session: [],
      account: [],
      verification: [],
    }),
    rateLimit: { enabled: false },
    plugins: [
      emailOTP({
        sendVerificationOTP: async ({ email, otp }) => {
          codes.set(email, otp);
        },
      }),
    ],
  });
  const post = async (path: string, body: unknown) => {
    const request = new Request(`${site}/api/auth${path}`, {
      method: "POST",
      headers: {
        origin: site,
        "content-type": "application/json",
        [EMBEDDED_FRAME_HEADER]: "1",
      },
      body: JSON.stringify(body),
    });
    return withEmbeddedFrameCookies(request, await auth.handler(request));
  };

  await post("/email-otp/send-verification-otp", {
    email: "olga@example.ru",
    type: "sign-in",
  });
  const signedIn = await post("/sign-in/email-otp", {
    email: "olga@example.ru",
    otp: codes.get("olga@example.ru"),
  });
  expect(signedIn.status).toBe(200);
  const sessionCookie = signedIn.headers
    .getSetCookie()
    .find((cookie) => cookie.includes("better-auth.session_token="));
  expect(sessionCookie).toContain("SameSite=None");
  expect(sessionCookie).toContain("Partitioned");
  expect(sessionCookie).toContain("HttpOnly");

  const session = await auth.api.getSession({
    headers: new Headers({ cookie: sessionCookie?.split(";")[0] ?? "" }),
  });
  expect(session?.user.email).toBe("olga@example.ru");
});
