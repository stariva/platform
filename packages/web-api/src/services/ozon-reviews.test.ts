import { expect, test } from "bun:test";
import { mediaFromOzonReview } from "./ozon-review-media";

test("Ozon media keeps only unique https photos and videos with previews", () => {
  expect(
    mediaFromOzonReview({
      id: "review-1",
      sku: 123,
      text: "Отлично",
      rating: 5,
      published_at: "2026-09-03T17:30:58Z",
      photos: [
        { url: "https://cdn.example/1.jpg", width: 900, height: 1200 },
        { url: "https://cdn.example/1.jpg", width: 900, height: 1200 },
        { url: "http://cdn.example/insecure.jpg" },
      ],
      videos: [
        {
          url: "https://cdn.example/review.mp4",
          preview_url: "https://cdn.example/preview.jpg",
          short_video_preview_url: "https://cdn.example/short.mp4",
          width: 720,
          height: 1280,
        },
        {
          url: "https://cdn.example/review.mp4",
          preview_url: "https://cdn.example/duplicate.jpg",
        },
        { url: "http://cdn.example/insecure.mp4" },
      ],
    }),
  ).toEqual({
    photos: ["https://cdn.example/1.jpg"],
    videos: [
      {
        url: "https://cdn.example/review.mp4",
        previewUrl: "https://cdn.example/preview.jpg",
        shortPreviewUrl: "https://cdn.example/short.mp4",
        width: 720,
        height: 1280,
      },
    ],
  });
});

test("Ozon media drops insecure preview urls but keeps the https video itself", () => {
  expect(
    mediaFromOzonReview({
      id: "review-1",
      sku: 123,
      text: "",
      rating: 4,
      published_at: "2026-09-03T17:30:58Z",
      photos: [],
      videos: [
        {
          url: "https://cdn.example/review.mp4",
          preview_url: "http://cdn.example/preview.jpg",
        },
      ],
    }).videos,
  ).toEqual([{ url: "https://cdn.example/review.mp4" }]);
});
