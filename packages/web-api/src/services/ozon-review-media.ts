import type { ReviewVideo } from "@stariva/db/schema";

export interface OzonReviewMediaInfo {
  photos: { url: string }[];
  videos: {
    url: string;
    preview_url?: string;
    short_video_preview_url?: string;
    width?: number;
    height?: number;
  }[];
}

function httpsOnly(urls: string[]): string[] {
  return [...new Set(urls.filter((url) => url.startsWith("https://")))].filter(
    Boolean,
  );
}

/** Медиа отзыва в формате нашей БД; не-HTTPS ссылки на витрину не попадают. */
export function mediaFromOzonReview(info: OzonReviewMediaInfo): {
  photos: string[];
  videos: ReviewVideo[];
} {
  const photos = httpsOnly(info.photos.map((photo) => photo.url));
  const videos: ReviewVideo[] = [];
  const seen = new Set<string>();
  for (const video of info.videos) {
    if (!video.url.startsWith("https://") || seen.has(video.url)) continue;
    seen.add(video.url);
    videos.push({
      url: video.url,
      ...(video.preview_url?.startsWith("https://") && {
        previewUrl: video.preview_url,
      }),
      ...(video.short_video_preview_url?.startsWith("https://") && {
        shortPreviewUrl: video.short_video_preview_url,
      }),
      ...(video.width && { width: video.width }),
      ...(video.height && { height: video.height }),
    });
  }
  return { photos, videos };
}
