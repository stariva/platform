import { ORPCError } from "@orpc/server";
import { logger } from "@stariva/config";
import {
  createUploadUrl,
  getDownloadUrl,
  HLS_FILE_PATTERN,
  hlsContentType,
  isStorageConfigured,
} from "@stariva/storage";
import { jobs } from "../procedures";
import {
  isOzonDeliveryConfigured,
  syncOzonPickupPoints,
} from "../services/ozon-pvz";
import {
  isOzonSellerConfigured,
  pullStockFromOzon,
} from "../services/ozon-stock";
import { savePagespeedResults } from "../services/pagespeed";
import { saveSiteHealthResults } from "../services/site-health";
import { claimMirrorSyncBatch } from "../services/storage-mirror";
import {
  claimNextVideo,
  completeRendition,
  extendRenditionLease,
  failRendition,
  getAttemptHlsPrefix,
} from "../services/video-renditions";
import { recentRange } from "../services/yandex/common";
import {
  DirectReportPendingError,
  isDirectConfigured,
  syncDirectReport,
} from "../services/yandex/direct";
import {
  isMetrikaConfigured,
  MetrikaLogsPendingError,
  syncMetrikaGoals,
  syncMetrikaLogs,
} from "../services/yandex/metrika";
import { uploadOfflineConversions } from "../services/yandex/offline-conversions";

// ffmpeg читает исходник по этой ссылке всё время нарезки
const SOURCE_URL_TTL_SECONDS = 6 * 60 * 60;
const UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60;

const claim = jobs.videos.claim.handler(async ({ input, errors }) => {
  if (!isStorageConfigured()) throw errors.STORAGE_NOT_CONFIGURED();

  const job = await claimNextVideo(input?.version ?? 1);
  if (!job) return { job: null };
  return {
    job: {
      ...job,
      sourceUrl: await getDownloadUrl(job.videoKey, {
        expiresIn: SOURCE_URL_TTL_SECONDS,
      }),
    },
  };
});

const heartbeat = jobs.videos.heartbeat.handler(async ({ input, errors }) => {
  if (!(await extendRenditionLease(input))) throw errors.ATTEMPT_LOST();
});

const uploadUrls = jobs.videos.uploadUrls.handler(async ({ input, errors }) => {
  const { files } = input;
  // Имена файлов знает только @stariva/storage, поэтому проверяем здесь,
  // а не в контракте: контракт не тянет за собой S3 SDK
  if (!files.every((file) => HLS_FILE_PATTERN.test(file))) {
    throw new ORPCError("BAD_REQUEST", { message: "invalid_hls_file" });
  }
  if (!isStorageConfigured()) throw errors.STORAGE_NOT_CONFIGURED();

  const prefix = await getAttemptHlsPrefix(input);
  if (!prefix) throw errors.ATTEMPT_LOST();

  const entries = await Promise.all(
    files.map(async (file) => {
      const contentType = hlsContentType(file);
      const url = await createUploadUrl(`${prefix}/${file}`, contentType, {
        expiresIn: UPLOAD_URL_TTL_SECONDS,
      });
      return [file, { url, contentType }] as const;
    }),
  );
  return { uploads: Object.fromEntries(entries) };
});

const complete = jobs.videos.complete.handler(async ({ input, errors }) => {
  const result = await completeRendition(input, input.durationSeconds);
  if (result === "not_found") throw errors.ATTEMPT_LOST();
  if (result === "missing_playlist") throw errors.PLAYLIST_MISSING();
});

const fail = jobs.videos.fail.handler(async ({ input }) => {
  await failRendition(input, input.error);
});

/**
 * Повторный прогон безопасен: отправленное помечено и второй раз не уйдёт.
 * Поэтому при сбоях отдаём ошибку, и Hatchet повторяет прогон целиком.
 */
const sweep = jobs.reminders.sweep.handler(async ({ context, errors }) => {
  const result = await context.services.runWorkshopReminderSweep();
  if (result.failed > 0) throw errors.REMINDERS_FAILED({ data: result });
  return result;
});

const storageSweep = jobs.storage.sweep.handler(
  async ({ input, errors, context }) => {
    if (!isStorageConfigured()) throw errors.STORAGE_NOT_CONFIGURED();
    const { deleted, bytes, renditions } =
      await context.services.runWorkshopStorageSweep({
        dryRun: input?.dryRun ?? false,
      });
    return { deleted, bytes, renditions };
  },
);

const storageMirrorSync = jobs.storage.mirrorSync.handler(
  async ({ input, errors }) => {
    if (!isStorageConfigured()) throw errors.STORAGE_NOT_CONFIGURED();
    return claimMirrorSyncBatch(input ?? {});
  },
);

// Визиты за день закрываются через полчаса после полуночи, а Директ
// дописывает конверсии задним числом — поэтому окна с запасом.
const METRIKA_DAYS = 7;
const DIRECT_DAYS = 14;

function analyticsRange(
  input: { from?: string; to?: string },
  days: number,
): { from: string; to: string } {
  const recent = recentRange(days);
  const range = { from: input.from ?? recent.from, to: input.to ?? recent.to };
  if (range.from > range.to) {
    throw new ORPCError("BAD_REQUEST", { message: "invalid_range" });
  }
  return range;
}

/**
 * Необработанную ошибку синхронизации (внешнее API ответило ошибкой, битый
 * ответ, сбой базы) заворачиваем в контрактную с текстом первопричины: иначе
 * oRPC прячет её от клиента, и в Hatchet виден просто Internal Server Error.
 * Эндпоинты вызывает только свой воркер — детали отдавать безопасно.
 */
function failureDetails(error: unknown): { message: string; cause: unknown } {
  // DrizzleQueryError пишет только SQL в message, а первопричину кладёт в cause.
  // Сначала отдаём самый глубокий cause — без него в Hatchet виден просто Failed query.
  const messages: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current != null && !seen.has(current) && messages.length < 5) {
    seen.add(current);
    messages.push(current instanceof Error ? current.message : String(current));
    current = current instanceof Error ? current.cause : undefined;
  }
  return {
    message: messages.reverse().join("; ").slice(0, 500),
    cause: error,
  };
}

const metrikaGoals = jobs.analytics.metrikaGoals.handler(async ({ errors }) => {
  if (!isMetrikaConfigured()) throw errors.ANALYTICS_NOT_CONFIGURED();
  try {
    return await syncMetrikaGoals();
  } catch (error) {
    // Свои ORPCError отдаём как есть
    if (error instanceof ORPCError) throw error;
    throw errors.ANALYTICS_FAILED(failureDetails(error));
  }
});

const metrikaLogs = jobs.analytics.metrikaLogs.handler(
  async ({ input, errors }) => {
    if (!isMetrikaConfigured()) throw errors.ANALYTICS_NOT_CONFIGURED();
    try {
      return await syncMetrikaLogs(
        input.source,
        analyticsRange(input, METRIKA_DAYS),
      );
    } catch (error) {
      if (error instanceof MetrikaLogsPendingError)
        throw errors.ANALYTICS_PENDING({ cause: error });
      // Свои ORPCError (валидация диапазона и т. п.) отдаём как есть
      if (error instanceof ORPCError) throw error;
      throw errors.ANALYTICS_FAILED(failureDetails(error));
    }
  },
);

const directReport = jobs.analytics.directReport.handler(
  async ({ input, errors }) => {
    if (!isDirectConfigured()) throw errors.ANALYTICS_NOT_CONFIGURED();
    try {
      return await syncDirectReport(
        input.report,
        analyticsRange(input, DIRECT_DAYS),
      );
    } catch (error) {
      if (error instanceof DirectReportPendingError)
        throw errors.ANALYTICS_PENDING({ cause: error });
      // Свои ORPCError (валидация диапазона и т. п.) отдаём как есть
      if (error instanceof ORPCError) throw error;
      throw errors.ANALYTICS_FAILED(failureDetails(error));
    }
  },
);

const ozonSyncStock = jobs.ozon.syncStock.handler(
  async ({ context, errors }) => {
    if (!isOzonSellerConfigured()) {
      return { configured: false, checked: 0, lowered: [] };
    }
    try {
      const result = await pullStockFromOzon();
      if (result.lowered.length > 0) {
        // Страница товара показывает наличие и число оставшихся штук
        context.services.revalidatePaths(
          result.lowered.map((p) => `/catalog/${p.category}/${p.slug}`),
        );
      }
      return result;
    } catch (error) {
      logger.error("ozon.stock.pull_error", error);
      throw errors.OZON_REQUEST_FAILED(failureDetails(error));
    }
  },
);

const ozonPvzSync = jobs.pvz.sync.handler(async ({ errors, signal }) => {
  if (!isOzonDeliveryConfigured()) {
    return { configured: false, upserted: 0, deactivated: 0 };
  }
  try {
    return await syncOzonPickupPoints(signal);
  } catch (error) {
    logger.error("ozon.pvz.sync_error", error);
    throw errors.OZON_REQUEST_FAILED(failureDetails(error));
  }
});

const metrikaConversions = jobs.analytics.metrikaConversions.handler(
  async ({ errors }) => {
    if (!isMetrikaConfigured()) throw errors.ANALYTICS_NOT_CONFIGURED();
    try {
      return await uploadOfflineConversions();
    } catch (error) {
      if (error instanceof ORPCError) throw error;
      throw errors.ANALYTICS_FAILED(failureDetails(error));
    }
  },
);

export const jobsRouter = {
  videos: { claim, heartbeat, uploadUrls, complete, fail },
  emails: {
    syncEvents: jobs.emails.syncEvents.handler(({ context }) =>
      context.services.syncEmailEvents(),
    ),
  },
  reminders: { sweep },
  storage: { sweep: storageSweep, mirrorSync: storageMirrorSync },
  analytics: { metrikaGoals, metrikaLogs, directReport, metrikaConversions },
  pagespeed: {
    report: jobs.pagespeed.report.handler(async ({ input }) => ({
      saved: await savePagespeedResults(input.results),
    })),
  },
  siteHealth: {
    report: jobs.siteHealth.report.handler(async ({ input }) => ({
      saved: await saveSiteHealthResults(input.results),
    })),
  },
  madeToOrder: {
    sweep: jobs.madeToOrder.sweep.handler(({ context, input }) =>
      // Крон зовёт только пульс (orders: false); кнопка в админке — всё
      context.services.sweepMadeToOrderDeliveries({
        orders: input?.orders !== false,
      }),
    ),
  },
  ozon: {
    syncStock: ozonSyncStock,
    syncOrderStatuses: jobs.ozon.syncOrderStatuses.handler(({ context }) =>
      context.services.syncOzonOrderDeliveryStatuses(),
    ),
  },
  pvz: { sync: ozonPvzSync },
  npd: {
    sweep: jobs.npd.sweep.handler(({ context }) =>
      context.services.runNpdIssuingSweep(),
    ),
  },
};
