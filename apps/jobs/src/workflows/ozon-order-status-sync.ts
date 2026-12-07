import { hatchet } from "../client";
import { webApi } from "../lib/web-api";

/**
 * Статусы активных отправлений Ozon — каждые 10 минут. У Ozon нет webhook:
 * сайт сам спрашивает оба API (Seller для заказов из наличия и Доставку для
 * бизнеса для заказов под заказ), переводит заказ в «в пути», «в пункте
 * выдачи» или «доставлен» и пишет покупателю. Повтор безопасен: переход
 * атомарен, а письмо имеет ключ идемпотентности.
 */
export const ozonOrderStatusSyncWorkflow = hatchet.workflow({
  name: "ozon-order-status-sync",
  on: {
    cron: "*/10 * * * *",
  },
});

ozonOrderStatusSyncWorkflow.task({
  name: "sync-order-statuses",
  retries: 2,
  executionTimeout: "90s",
  fn: () =>
    webApi.jobs.ozon.syncOrderStatuses(undefined, {
      context: { timeout: 80_000 },
    }),
});
