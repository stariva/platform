"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { DownloadIcon, MailCheckIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  ConsentCheckbox,
  MarketingConsentLabel,
  PD_CONSENT_ERROR,
  PersonalDataConsentLabel,
} from "@/components/stariva/consent-checkbox";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { reachGoal } from "@/lib/analytics";
import { RASKRASKA_FIGURE_COUNT } from "@/lib/raskraska";
import { formErrorMessage, isServerError, webApi } from "@/lib/web-api";

/**
 * Лид-магнит раскраски: PDF-пак всех контуров за подписку. Форма — та же
 * механика рассылки с двумя согласиями, только источник "raskraska" и после
 * успеха вместо тоста открывается кнопка скачивания: файл отдаётся сразу,
 * письмо ждать не нужно.
 */

const packSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Введите email")
    .email("Укажите корректный email"),
  personalDataConsent: z.boolean().refine((v) => v, PD_CONSENT_ERROR),
  // Рассылка — реклама, нужно предварительное согласие (ст. 18 38-ФЗ).
  marketingConsent: z
    .boolean()
    .refine((v) => v, "Нужно согласие на получение рассылки"),
});

type PackFormValues = z.infer<typeof packSchema>;

export const PACK_DOWNLOAD_URL = "/api/raskraska-pack";

export function RaskraskaPackForm() {
  const [submitting, setSubmitting] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const form = useForm<PackFormValues>({
    resolver: zodResolver(packSchema),
    defaultValues: {
      email: "",
      personalDataConsent: false,
      marketingConsent: false,
    },
  });

  async function onSubmit(data: PackFormValues) {
    setSubmitting(true);
    try {
      await webApi.forms.subscribeNewsletter({
        email: data.email,
        source: "raskraska",
        // Галочки уже проверила схема формы; сервер проверит ещё раз
        personalDataConsent: data.personalDataConsent as true,
        marketingConsent: data.marketingConsent as true,
      });
      reachGoal("raskraska_pack", {});
      setUnlocked(true);
    } catch (error) {
      toast.error(
        isServerError(error)
          ? formErrorMessage(error, "Не удалось оформить подписку")
          : "Ошибка соединения. Попробуйте ещё раз.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (unlocked) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-(--ny-accent)/10">
          <MailCheckIcon className="size-6 text-(--ny-accent)" />
        </span>
        <p className="text-espresso">
          Готово! Пак раскрасок ваш — все {RASKRASKA_FIGURE_COUNT} контуров
          одним файлом.
        </p>
        <Button
          asChild
          size="lg"
          className="min-h-12 rounded-full bg-(--ny-accent) px-8 text-white hover:bg-(--ny-deep)"
        >
          <a
            href={PACK_DOWNLOAD_URL}
            download
            onClick={() => reachGoal("raskraska_pack_download", {})}
          >
            <DownloadIcon className="size-4" />
            Скачать PDF-пак
          </a>
        </Button>
        <p className="text-[13px] leading-snug text-taupe">
          Печатайте на обычной бумаге А4 — контуры уже разложены по страницам.
        </p>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        className="mx-auto flex max-w-md flex-col gap-4"
        onSubmit={form.handleSubmit(onSubmit)}
      >
        <div className="flex flex-col items-start gap-4 sm:flex-row">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem className="w-full flex-1" data-analytics-private>
                <FormLabel className="sr-only">Ваш email</FormLabel>
                <FormControl>
                  <Input
                    type="email"
                    placeholder="Ваш email"
                    autoComplete="email"
                    disabled={submitting}
                    className="min-h-12 rounded-full border-espresso/15 bg-white text-espresso placeholder:text-taupe focus-visible:border-(--ny-accent)"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-full bg-(--ny-accent) px-6 text-white hover:bg-(--ny-deep) sm:w-auto"
          >
            {submitting ? "Отправляем…" : "Получить пак"}
          </Button>
        </div>
        <FormField
          control={form.control}
          name="personalDataConsent"
          render={({ field, fieldState }) => (
            <ConsentCheckbox
              checked={field.value}
              onCheckedChange={field.onChange}
              error={fieldState.error?.message}
            >
              <PersonalDataConsentLabel />
            </ConsentCheckbox>
          )}
        />
        <FormField
          control={form.control}
          name="marketingConsent"
          render={({ field, fieldState }) => (
            <ConsentCheckbox
              checked={field.value}
              onCheckedChange={field.onChange}
              error={fieldState.error?.message}
            >
              <MarketingConsentLabel />
            </ConsentCheckbox>
          )}
        />
      </form>
    </Form>
  );
}
