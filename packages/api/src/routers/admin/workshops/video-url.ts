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
  .handler(async ({ input }) => {
    if (!isStorageConfigured()) {
      throw new ORPCError("PRECONDITION_FAILED", {
        message: "Хранилище не настроено",
      });
    }
    const fileName = input.key.split("/").pop() ?? "video.mp4";
    return {
      fileName,
      url: await getDownloadUrl(input.key, {
        expiresIn: LINK_TTL_SECONDS,
        downloadFileName: fileName,
      }),
    };
  });
