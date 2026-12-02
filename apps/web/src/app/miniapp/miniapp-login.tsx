"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { authClient, signIn } from "@/lib/auth/client";
import {
  PROFILE_REQUIRED,
  SIGN_IN_CALLBACK_HEADER,
  SIGN_IN_CODE_LENGTH,
} from "@/lib/auth/sign-in-shared";
import { useFormToken } from "@/lib/auth/use-form-token";
import { MiniAppShell } from "./miniapp-ui";
import {
  embeddedFrameHeaders,
  isEmbeddedFrame,
  openExternal,
  telegramHaptic,
} from "./telegram";

/** Тот же экран на сайте: туда ведём, если фрейм не сохранил вход. */
function sitePath(callbackPath: string) {
  return callbackPath === "/miniapp"
    ? "/account/workshops"
    : callbackPath.replace(/^\/miniapp\//, "/account/");
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inputClass =
  "min-h-14 w-full rounded-2xl bg-white px-4 text-base text-espresso ring-1 ring-espresso/12 outline-none transition focus:ring-2 focus:ring-terracotta";

/**
 * Вход именно для покупателей сайта: почта → шестизначный код → cookie-сессия
 * Stariva. Регистрацию здесь не делаем: согласие на обработку ПДн берёт сайт.
 */
export function MiniAppLogin({ callbackPath }: { callbackPath: string }) {
  const router = useRouter();
  const formTokenOptions = useFormToken();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [resendIn, setResendIn] = useState(0);
  // Браузер не сохранил cookie во фрейме (блокирует сторонние cookie)
  const [cookieBlocked, setCookieBlocked] = useState(false);
  const ids = useId();
  const address = email.trim().toLowerCase();

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function sendCode() {
    setBusy(true);
    setError(undefined);
    const { error: authError } = await authClient.emailOtp.sendVerificationOtp({
      email: address,
      type: "sign-in",
      fetchOptions: {
        headers: {
          ...formTokenOptions().headers,
          [SIGN_IN_CALLBACK_HEADER]: callbackPath,
        },
      },
    });
    setBusy(false);
    if (authError) {
      setError(
        authError.message || "Не удалось отправить код. Попробуйте ещё раз.",
      );
      telegramHaptic("error");
      return false;
    }
    setCode("");
    setResendIn(60);
    telegramHaptic("success");
    return true;
  }

  async function submitEmail(event: FormEvent) {
    event.preventDefault();
    if (!EMAIL_PATTERN.test(address)) {
      setError("Введите email, например olga@mail.ru");
      return;
    }
    if (await sendCode()) setStep("code");
  }

  async function submitCode(value: string) {
    if (busy) return;
    if (value.length !== SIGN_IN_CODE_LENGTH) {
      setError(`В коде ${SIGN_IN_CODE_LENGTH} цифр`);
      return;
    }
    setBusy(true);
    setError(undefined);
    const { error: authError } = await signIn.emailOtp({
      email: address,
      otp: value,
      fetchOptions: { headers: embeddedFrameHeaders() },
    });
    if (!authError && isEmbeddedFrame()) {
      const { data } = await authClient.getSession({
        fetchOptions: { headers: embeddedFrameHeaders() },
      });
      if (!data) {
        setBusy(false);
        setCookieBlocked(true);
        telegramHaptic("error");
        return;
      }
    }
    setBusy(false);
    if (!authError) {
      telegramHaptic("success");
      router.replace(callbackPath);
      router.refresh();
      return;
    }
    telegramHaptic("error");
    setCode("");
    if (authError.code === PROFILE_REQUIRED) {
      setError(
        "На эту почту пока нет кабинета Stariva. Оформите покупку на stariva.ru — после неё мастер-класс появится здесь.",
      );
    } else {
      setError(
        authError.code === "INVALID_OTP"
          ? "Неверный код. Сверьте цифры с последним письмом."
          : authError.message || "Не удалось проверить код. Запросите новый.",
      );
    }
  }

  return (
    <MiniAppShell>
      <div className="px-5 pb-8 pt-[max(2rem,env(safe-area-inset-top))]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-terracotta">
          Stariva · видеотека
        </p>
        <h1 className="mt-4 font-serif text-[3.2rem] leading-[.92] tracking-tight">
          Ваши мастер-классы — всегда под рукой
        </h1>
        <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-taupe">
          Войдите по почте, на которую покупали мастер-класс на stariva.ru.
          Пароль не нужен: пришлём короткий код.
        </p>
        <div className="mt-7 rounded-[1.8rem] bg-white p-5 shadow-sm ring-1 ring-espresso/8">
          {cookieBlocked ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-taupe">
                Код верный, но этот браузер не даёт сохранить вход во встроенном
                окне Telegram. Откройте мастер-класс в приложении Telegram на
                телефоне или прямо на сайте.
              </p>
              <button
                type="button"
                onClick={() =>
                  openExternal(
                    new URL(sitePath(callbackPath), window.location.origin)
                      .href,
                  )
                }
                className="min-h-14 w-full rounded-2xl bg-terracotta text-base font-semibold text-parchment"
              >
                Открыть на сайте
              </button>
            </div>
          ) : step === "email" ? (
            <form onSubmit={submitEmail} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor={`${ids}-email`}
                  className="mb-2 block text-sm font-medium"
                >
                  Email покупателя
                </label>
                <input
                  id={`${ids}-email`}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="olga@mail.ru"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError(undefined);
                  }}
                  disabled={busy}
                  className={inputClass}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-14 w-full rounded-2xl bg-terracotta text-base font-semibold text-parchment disabled:opacity-60"
              >
                {busy ? "Отправляем код…" : "Получить код"}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-taupe">
                Код отправлен на{" "}
                <span className="font-medium text-espresso">{address}</span>.{" "}
                <button
                  type="button"
                  className="underline underline-offset-4"
                  onClick={() => {
                    setStep("email");
                    setError(undefined);
                  }}
                >
                  Изменить
                </button>
              </p>
              <div>
                <label
                  htmlFor={`${ids}-code`}
                  className="mb-2 block text-sm font-medium"
                >
                  Код из письма
                </label>
                <input
                  id={`${ids}-code`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  maxLength={SIGN_IN_CODE_LENGTH}
                  value={code}
                  onChange={(event) => {
                    const digits = event.target.value
                      .replace(/\D/g, "")
                      .slice(0, SIGN_IN_CODE_LENGTH);
                    setCode(digits);
                    setError(undefined);
                    if (digits.length === SIGN_IN_CODE_LENGTH)
                      void submitCode(digits);
                  }}
                  disabled={busy}
                  className={`${inputClass} text-center text-3xl font-semibold tracking-[0.38em]`}
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitCode(code)}
                className="min-h-14 w-full rounded-2xl bg-terracotta text-base font-semibold text-parchment disabled:opacity-60"
              >
                {busy ? "Проверяем…" : "Войти"}
              </button>
              <div className="text-center text-sm text-taupe">
                {resendIn > 0 ? (
                  `Отправить код ещё раз можно через ${resendIn} с`
                ) : (
                  <button
                    type="button"
                    onClick={() => void sendCode()}
                    className="underline underline-offset-4"
                  >
                    Отправить код ещё раз
                  </button>
                )}
              </div>
            </div>
          )}
          <div aria-live="polite" className="mt-4">
            {error ? (
              <p
                role="alert"
                className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm leading-relaxed text-destructive"
              >
                {error}
              </p>
            ) : null}
          </div>
        </div>
        <p className="mt-5 text-sm leading-relaxed text-taupe">
          Введите код из письма здесь — переключаться в браузер не нужно.
        </p>
      </div>
    </MiniAppShell>
  );
}
