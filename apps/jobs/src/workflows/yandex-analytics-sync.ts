import { hatchet } from "../client";
import { webApi } from "../lib/web-api";

/**
 * Каждое утро забирает к себе Метрику и Директ для анализа покупателей:
 * цели и сырые визиты и события Метрики за неделю (Logs API), статистику
 * Директа по срезам и поисковые запросы за две недели (Reports API).
 * Вместе со статистикой Директа пересчитываются расходы привязанных к нему
 * кампаний CRM за те же дни.
 *
 * Работу делает сайт (jobs.analytics.*). Директ запускается независимо от
 * обновления целей Метрики и использует уже сохранённые цели. Яндекс готовит
 * выгрузки асинхронно; не успел — сайт отвечает ANALYTICS_PENDING, и Hatchet
 * повторяет задание через несколько минут, подхватывая тот же запрос.
 * Повторы безопасны: визиты перезаписываются по id, статистика за дни —
 * целиком.
 */
export const yandexAnalyticsSyncWorkflow = hatchet.workflow({
  name: "yandex-analytics-sync",
  // 07:20 по Москве: вчерашние логи Метрики уже готовы
  on: { cron: "20 4 * * *" },
});

const retry = {
  retries: 6,
  backoff: { factor: 2, maxSeconds: 900 },
  executionTimeout: "300s",
} as const;
const timeout = { context: { timeout: 290_000 } };

const goals = yandexAnalyticsSyncWorkflow.task({
  name: "metrika-goals",
  ...retry,
  fn: () => webApi.jobs.analytics.metrikaGoals(undefined, timeout),
});

yandexAnalyticsSyncWorkflow.task({
  name: "metrika-visits",
  parents: [goals],
  ...retry,
  fn: () => webApi.jobs.analytics.metrikaLogs({ source: "visits" }, timeout),
});

const hits = yandexAnalyticsSyncWorkflow.task({
  name: "metrika-hits",
  parents: [goals],
  ...retry,
  fn: () => webApi.jobs.analytics.metrikaLogs({ source: "hits" }, timeout),
});

// Конверсии досылаем после выгрузки хитов: по ним отсекаем цели,
// которые браузер уже успел отправить сам.
yandexAnalyticsSyncWorkflow.task({
  name: "metrika-offline-conversions",
  parents: [hits],
  ...retry,
  fn: () => webApi.jobs.analytics.metrikaConversions(undefined, timeout),
});

yandexAnalyticsSyncWorkflow.task({
  name: "direct-stats",
  ...retry,
  fn: () => webApi.jobs.analytics.directReport({ report: "stats" }, timeout),
});

yandexAnalyticsSyncWorkflow.task({
  name: "direct-search-queries",
  ...retry,
  fn: () =>
    webApi.jobs.analytics.directReport({ report: "search_queries" }, timeout),
});
