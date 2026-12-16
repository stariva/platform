import { expect, test } from "bun:test";
import { toAdminOrder } from "./shape";

const order = {
  id: "order",
  number: 1048,
  kind: "stock",
  status: "paid",
  userId: null,
  contactName: "Покупатель",
  contactPhone: "79990000000",
  contactEmail: null,
  preferredContactChannel: null,
  contactMessenger: null,
  amountProducts: 279_000,
  amountDiscount: 0,
  amountDelivery: 21_200,
  amountTotal: 300_200,
  promoCode: null,
  paymentId: "robokassa:1011",
  deliveryMethod: "pickup",
  deliveryPointId: null,
  deliveryAddress: null,
  checkoutSnapshot: null,
  customerNotes: null,
  deliveryNote: null,
  depositAmount: null,
  leadTime: null,
  paymentDueAt: null,
  approvedAt: null,
  requestedAt: null,
  depositPaidAt: null,
  declineReason: null,
  attribution: null,
  visitor: null,
  gift: false,
  kitAccessMode: null,
  masterNotes: null,
  trackingNumber: null,
  requestNumber: null,
  staffNotifiedAt: null,
  ozonOrderId: null,
  ozonPostingNumbers: null,
  ozonShipmentStatus: "created",
  ozonShipmentAttemptId: null,
  ozonShipmentAttemptedAt: null,
  ozonStatusCheckedAt: null,
  createdAt: new Date("2026-12-14T16:05:51Z"),
  paidAt: new Date("2026-12-14T16:07:13Z"),
} as unknown as Parameters<typeof toAdminOrder>[0];

test("toAdminOrder exposes the Robokassa invoice payment method", () => {
  const view = toAdminOrder(order, [], [], new Map(), {
    id: 1011,
    paymentMethod: "YandexPayVipPNR",
  });

  expect(view.robokassaInvoice).toEqual({
    id: 1011,
    paymentMethod: "YandexPayVipPNR",
  });
});

test("toAdminOrder leaves Robokassa invoice empty for other providers", () => {
  const view = toAdminOrder(order, [], [], new Map());

  expect(view.robokassaInvoice).toBeNull();
});
