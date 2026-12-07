import { ORPCError } from "@orpc/server";
import {
  getDownloadUrl,
  isStorageConfigured,
  isWorkshopVideoKey,
} from "@stariva/storage";
import { z } from "zod";

import { adminProcedure } from "../../../orpc";

/** Ссылка живёт недолго: её открывают сразу по нажатию. */
const LINK_TTL_SECONDS = 5 * 60;

interface VideoDownloadStorage {
  isStorageConfigured(): boolean;
  getDownloadUrl(
    key: string,
    options: { expiresIn: number; downloadFileName: string },
  ): Promise<string>;
}

/** Подписывает исходник видео как attachment; в тестах хранилище подменяется без mock.module. */
export async function createVideoDownloadUrl(
  key: string,
  storage: VideoDownloadStorage,
): Promise<{ fileName: string; url: string }> {
  if (!storage.isStorageConfigured()) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "Хранилище не настроено",
    });
  }
  const fileName = key.split("/").pop() ?? "video.mp4";
  return {
    fileName,
    url: await storage.getDownloadUrl(key, {
      expiresIn: LINK_TTL_SECONDS,
      downloadFileName: fileName,
    }),
  };
}

/**
 * Ссылка на исходное видео урока, чтобы скачать его из админки. Отдаём только
 * файлы в корне папки курса: PDF, HLS-куски и чужие объекты этим путём не скачать.
 */
export const videoUrl = adminProcedure
  .input(
    z.object({
      key: z
        .string()
        .max(500)
        .refine(isWorkshopVideoKey, "Это не ключ исходного видео урока"),
    }),
  )
  .handler(({ input }) =>
    createVideoDownloadUrl(input.key, { isStorageConfigured, getDownloadUrl }),
  );
