import { ORPCError } from "@orpc/server";
import {
  and,
  eq,
  productOrderItems,
  productOrderPayments,
  productOrders,
  robokassaInvoices,
} from "@stariva/db";
import { z } from "zod";

import { adminProcedure } from "../../../orpc";
import { loadItemProducts } from "./item-products";
import { toAdminOrder } from "./shape";

function parseRobokassaInvoiceId(paymentId: string | null): number | null {
  if (!paymentId?.startsWith("robokassa:")) return null;
  const id = Number(paymentId.slice("robokassa:".length));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Один заказ со всеми позициями, фото изделий, доставкой и попытками оплаты. */
export const byId = adminProcedure
  .input(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, input }) => {
    const [order] = await context.db
      .select()
      .from(productOrders)
      .where(eq(productOrders.id, input.id));
    if (!order)
      throw new ORPCError("NOT_FOUND", { message: "Заказ не найден" });

    const invoiceId = parseRobokassaInvoiceId(order.paymentId);
    const [items, payments, invoices] = await Promise.all([
      context.db
        .select()
        .from(productOrderItems)
        .where(eq(productOrderItems.orderId, order.id)),
      context.db
        .select()
        .from(productOrderPayments)
        .where(eq(productOrderPayments.orderId, order.id)),
      invoiceId
        ? context.db
            .select({
              id: robokassaInvoices.id,
              paymentMethod: robokassaInvoices.paymentMethod,
            })
            .from(robokassaInvoices)
            .where(
              and(
                eq(robokassaInvoices.id, invoiceId),
                eq(robokassaInvoices.productOrderId, order.id),
              ),
            )
            .limit(1)
        : Promise.resolve([] as { id: number; paymentMethod: string | null }[]),
    ]);
    const products = await loadItemProducts(
      context.db,
      items.map((item) => item.productSlug),
    );
    return toAdminOrder(order, items, payments, products, invoices[0] ?? null);
  });
