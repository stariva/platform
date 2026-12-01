import { getCookie, setCookie } from "@orpc/server/helpers";
import { and, db, eq, orders } from "@stariva/db";
import type { WorkshopPurchaseServices } from "@stariva/web-api";
import { hasAccess, normalizeAccessCode } from "@stariva/web-api";
import { after } from "next/server";
import { grantAccess } from "@/lib/account/access";
import { attributionFromRequest } from "@/lib/campaign-attribution";
import { LEGAL_VERSION } from "@/lib/legal";
import {
  attachPaymentId,
  createOrder,
  type WorkshopOrder,
} from "@/lib/payments/orders";
import {
  createInvoice,
  isRobokassaConfigured,
  paymentUrl,
  robokassaPaymentId,
} from "@/lib/payments/robokassa";
import { createPayment, isYooKassaConfigured } from "@/lib/payments/yookassa";
import { clientIp, collectVisitor } from "@/lib/visitor";
import {
  findAccessCode,
  redeemAccessCode,
  releaseAccessCodeAttempt,
  reserveAccessCodeAttempt,
} from "@/lib/workshops/access-codes";
import {
  releaseActivationAttempt,
  reserveActivationAttempt,
} from "@/lib/workshops/activation-attempts";
import {
  activateBoostyOrders,
  requestBoostyActivation,
} from "@/lib/workshops/boosty-activation";
import { issueBoostyOrderReceipt } from "@/lib/workshops/boosty-receipt";
import { bundleSlugs, getBundle } from "@/lib/workshops/bundles";
import { findOrCreateBuyer, sendLoginEmail } from "@/lib/workshops/buyer";
import { notifyWorkshopBooked, siteUrl } from "@/lib/workshops/notifications";
import {
  WORKSHOP_ORDER_COOKIE,
  workshopOrderCookieValue,
} from "@/lib/workshops/order-cookie";
import { reusePendingOrder } from "@/lib/workshops/pending-order";
import { getWorkshopBySlug } from "@/lib/workshops/workshops-db";
import { workshopPriceKopecks } from "@/lib/workshops-data";

/** Активация pending-заказа Boosty по email покупателя. */
export const activateBoostyService: WorkshopPurchaseServices["activateBoosty"] =
  async (input, meta) => {
    const ip = clientIp(meta.headers) ?? "unknown";
    let attemptId: string | null;
    try {
      attemptId = await reserveActivationAttempt(ip, "boosty");
    } catch (error) {
      // Сбой хранилища нельзя выдавать за исчерпанный лимит
      console.error("[boosty/activate] Не удалось проверить лимит:", error);
      return { status: "unavailable" };
    }
    if (!attemptId) return { status: "rate_limited" };

    let result: Awaited<ReturnType<typeof activateBoostyOrders>>;
    try {
      result = await activateBoostyOrders(input.email);
    } catch (error) {
      // Ручной резерв: админ увидит заявку и сверит оплату в Boosty
      console.error("[boosty/activate] Автоактивация не удалась:", error);
      try {
        await requestBoostyActivation(input.email);
      } catch (cause) {
        console.error("[boosty/activate] Не удалось создать заявку:", cause);
        return { status: "unavailable" };
      }
      return { status: "ok", queued: true };
    }

    if (result.activatedOrderIds.length > 0) {
      // Успешная активация не расходует лимит неудачных попыток
      await releaseActivationAttempt(attemptId);
      await Promise.all(
        result.activatedOrderIds.map((orderId) =>
          notifyWorkshopBooked(orderId),
        ),
      );
      // Чек — после ответа: запрос в «Мой налог» может занять десяток секунд
      after(async () => {
        await Promise.all(
          result.activatedOrderIds.map((orderId) =>
            issueBoostyOrderReceipt(orderId),
          ),
        );
      });
      console.info("[boosty/activate] Автоактивация по email", {
        orders: result.activatedOrderIds,
        ip,
      });
    } else if (result.paidOrderIds.length > 0) {
      // Доступ уже открыт: высылаем свежую ссылку входа
      await sendLoginEmail(input.email, "/account", meta.headers).catch(
        (error) =>
          console.error("[boosty/activate] Не удалось отправить вход:", error),
      );
      console.info("[boosty/activate] Повторная ссылка входа", { ip });
    }

    return { status: "ok", queued: false };
  };

/** Активация шестизначного кода с маркетплейса. */
export const redeemWorkshopService: WorkshopPurchaseServices["redeem"] = async (
  input,
  meta,
) => {
  const code = normalizeAccessCode(input.code);
  if (!code) return { status: "invalid_code" };

  const sessionUser = meta.user;
  if (!sessionUser) {
    if (!input.email) return { status: "missing_email" };
    if (input.personalDataConsent !== true) {
      return { status: "consent_required" };
    }
  }

  const ip = clientIp(meta.headers) ?? "unknown";
  const attemptId = await reserveAccessCodeAttempt(ip);
  if (!attemptId) return { status: "rate_limited" };

  const found = await findAccessCode(code);
  if (!found) return { status: "not_found" };
  if (found.redeemedAt) {
    return {
      status: "used",
      alreadyOwned: false,
      message:
        "Этот код уже активирован. Если это были вы — войдите по ссылке из письма или через «Войти».",
    };
  }

  const workshop = await getWorkshopBySlug(found.workshopSlug, "owned");
  if (!workshop) return { status: "unavailable" };

  const buyer =
    sessionUser ?? (await findOrCreateBuyer(input.email as string, ""));
  const coursePath = `/account/workshops/${workshop.slug}`;

  const alreadyOwned = async () => {
    if (!sessionUser) {
      await sendLoginEmail(buyer.email, coursePath, meta.headers).catch(
        (cause) =>
          console.error("[workshops/redeem] Не удалось отправить вход:", cause),
      );
    }
    return {
      status: "used" as const,
      alreadyOwned: true,
      message: sessionUser
        ? "Этот мастер-класс уже есть в вашем кабинете"
        : `Мастер-класс уже открыт для ${buyer.email}. Мы отправили на эту почту ссылку для входа.`,
      ...(sessionUser ? { coursePath } : {}),
    };
  };

  // Курс уже открыт — код не тратим: пригодится, если ошиблись почтой
  if (await hasAccess(buyer.id, workshop.slug)) return alreadyOwned();

  let order: Awaited<ReturnType<typeof redeemAccessCode>>;
  try {
    order = await redeemAccessCode({
      code: found,
      userId: buyer.id,
      email: buyer.email,
      releaseAt: workshop.releaseAt ? new Date(workshop.releaseAt) : null,
      visitor: await collectVisitor({ headers: meta.headers }),
    });
  } catch (cause) {
    if (cause instanceof Error && cause.message === "course_already_owned") {
      return alreadyOwned();
    }
    throw cause;
  }
  if (!order) {
    return {
      status: "used",
      alreadyOwned: false,
      message: "Этот код уже активирован.",
    };
  }
  await releaseAccessCodeAttempt(attemptId);

  console.info(
    `[workshops/redeem] Код ${found.id} активирован, заказ ${order.id}, курс «${workshop.slug}»`,
  );
  // Письмо с личной ссылкой и PDF-брифом, уведомление мастеру
  await notifyWorkshopBooked(order.id);

  return sessionUser
    ? { status: "activated" as const, coursePath }
    : { status: "sent" as const, email: buyer.email, title: workshop.title };
};

function rememberOrder(
  resHeaders: Headers | undefined,
  order: WorkshopOrder,
): void {
  // По этой cookie страница «Вы записаны» узнаёт браузер, оформивший заказ,
  // а повторное «Купить» открывает тот же платёж, а не заводит новый заказ
  setCookie(
    resHeaders,
    WORKSHOP_ORDER_COOKIE,
    workshopOrderCookieValue(order),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    },
  );
}

/** Создание заказа на мастер-класс или комбо и ссылки на оплату. */
export const createWorkshopPaymentService: WorkshopPurchaseServices["createPayment"] =
  async (input, meta) => {
    const bundle = getBundle(input.bundle);
    if (input.bundle && bundle?.main !== input.slug) {
      return { status: "bundle_not_found" };
    }

    const workshop = await getWorkshopBySlug(input.slug);
    if (!workshop) return { status: "workshop_not_found" };

    const sessionUser = meta.user;
    let buyer: { id: string; email: string };
    if (sessionUser) {
      buyer = sessionUser;
    } else {
      if (!input.email) return { status: "missing_email" };
      if (input.personalDataConsent !== true) {
        return { status: "consent_required" };
      }
      buyer = await findOrCreateBuyer(input.email, input.name ?? "");
    }

    const coursePath = `/account/workshops/${workshop.slug}`;
    const amountKopecks =
      bundle?.priceKopecks ?? workshopPriceKopecks(workshop);

    // Комбо считаем купленным, если есть хоть один его курс
    const owned = bundle
      ? (
          await Promise.all(
            bundleSlugs(bundle).map((slug) => hasAccess(buyer.id, slug)),
          )
        ).some(Boolean)
      : await hasAccess(buyer.id, workshop.slug);
    if (owned) {
      if (!sessionUser) {
        await sendLoginEmail(buyer.email, coursePath, meta.headers).catch(
          (error) =>
            console.error(
              "[payments/create] Не удалось отправить вход:",
              error,
            ),
        );
      }
      return {
        status: "already_owned",
        message: bundle
          ? `На ${buyer.email} уже куплен один из мастер-классов комбо. Второй можно купить отдельно — он выйдет дешевле.`
          : sessionUser
            ? "У вас уже есть доступ к этому курсу"
            : amountKopecks === 0
              ? `Мастер-класс уже открыт для ${buyer.email}. Мы отправили на эту почту ссылку для входа.`
              : `Этот мастер-класс уже куплен на ${buyer.email}. Мы отправили на эту почту ссылку для входа.`,
      };
    }

    // Бесплатный мастер-класс — выдаём доступ сразу
    if (amountKopecks === 0) {
      await grantAccess(buyer.id, workshop.slug);
      let emailSent = false;
      if (!sessionUser) {
        emailSent = await sendLoginEmail(buyer.email, coursePath, meta.headers)
          .then(() => true)
          .catch((error) => {
            console.error(
              "[payments/create] Не удалось отправить вход:",
              error,
            );
            return false;
          });
      }
      return { status: "free", emailSent };
    }

    if (input.provider === "boosty") {
      if (bundle || !workshop.boostyUrl) {
        return { status: "boosty_unavailable" };
      }
      let boostyOrderId = "";
      const [existing] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.userId, buyer.id),
            eq(orders.workshopSlug, workshop.slug),
            eq(orders.status, "pending"),
            eq(orders.paymentId, `boosty:${workshop.slug}`),
          ),
        )
        .limit(1);
      if (existing) {
        boostyOrderId = existing.id;
      } else {
        const order = await createOrder({
          userId: buyer.id,
          workshopSlug: workshop.slug,
          amountKopecks,
          contactEmail: buyer.email,
          attribution: attributionFromRequest({ headers: meta.headers }),
          visitor: await collectVisitor({ headers: meta.headers }),
        });
        await attachPaymentId(order.id, `boosty:${workshop.slug}`);
        boostyOrderId = order.id;
      }
      return {
        status: "payment",
        confirmationUrl: workshop.boostyUrl,
        orderId: boostyOrderId,
      };
    }

    if (
      input.provider === "robokassa"
        ? !isRobokassaConfigured()
        : !isYooKassaConfigured()
    ) {
      return { status: "payments_unavailable" };
    }

    const description = bundle
      ? `Комбо мастер-классов «${bundle.title}» — Stariva`
      : `Мастер-класс «${workshop.title}» — Stariva`;
    // Фиксация согласия и акцепта: редакция документов на момент заказа
    const consents = {
      offerAccepted: LEGAL_VERSION,
      ...(sessionUser ? {} : { pdConsent: LEGAL_VERSION }),
    };

    const reused = await reusePendingOrder(
      getCookie(meta.headers, WORKSHOP_ORDER_COOKIE),
      {
        userId: buyer.id,
        workshopSlug: workshop.slug,
        bundleSlug: bundle?.slug ?? null,
        amountKopecks,
        paymentProvider: input.provider,
      },
      (invoice) => paymentUrl(invoice, description, consents),
    );
    if (reused) {
      rememberOrder(meta.resHeaders, reused.order);
      return {
        status: "payment",
        confirmationUrl: reused.confirmationUrl,
        orderId: reused.order.id,
      };
    }

    const order = await createOrder({
      userId: buyer.id,
      workshopSlug: workshop.slug,
      bundleSlug: bundle?.slug ?? null,
      amountKopecks,
      contactEmail: buyer.email,
      attribution: attributionFromRequest({ headers: meta.headers }),
      visitor: await collectVisitor({ headers: meta.headers }),
    });

    try {
      let confirmationUrl: string | undefined;
      if (input.provider === "robokassa") {
        const invoice = await createInvoice(
          { kind: "workshop", orderId: order.id },
          amountKopecks,
        );
        await attachPaymentId(order.id, robokassaPaymentId(invoice.id));
        confirmationUrl = paymentUrl(invoice, description, consents);
      } else {
        const payment = await createPayment({
          amountKopecks,
          description,
          returnUrl: `${siteUrl()}/workshops/${workshop.slug}/booked?order=${order.id}`,
          metadata: {
            orderId: order.id,
            userId: buyer.id,
            slug: workshop.slug,
            ...(bundle ? { bundle: bundle.slug } : {}),
            ...consents,
          },
          // Идемпотентность по заказу — повторный клик не создаст второй платёж
          idempotenceKey: order.id,
        });

        await attachPaymentId(order.id, payment.id);
        confirmationUrl = payment.confirmation?.confirmation_url;
      }

      if (!confirmationUrl) return { status: "payment_link_missing" };
      rememberOrder(meta.resHeaders, order);
      return { status: "payment", confirmationUrl, orderId: order.id };
    } catch (error) {
      console.error("[payments/create] Ошибка создания платежа:", error);
      return { status: "payment_failed" };
    }
  };

export const workshopPurchaseServices: WorkshopPurchaseServices = {
  activateBoosty: activateBoostyService,
  redeem: redeemWorkshopService,
  createPayment: createWorkshopPaymentService,
};
