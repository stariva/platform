import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReviewRow } from "@stariva/db/schema";
import { reviewRowToReview } from "./review-row";

const row: ReviewRow = {
  id: "r-1",
  source: "ozon",
  rating: 5,
  text: "Красивая вещь",
  reviewerName: "Галина П.",
  productOfferId: "BELT_003",
  productTitle: "Пояс",
  photos: ["https://cdn.example/1.jpg", "https://cdn.example/2.jpg"],
  videos: [
    {
      url: "https://cdn.example/review.mp4",
      previewUrl: "https://cdn.example/review.jpg",
      width: 720,
      height: 1280,
    },
  ],
  reviewedAt: new Date("2026-09-03T17:30:58Z"),
  published: true,
  showPhotos: true,
  workshopSlug: null,
  userId: null,
  publishConsentAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

test("maps a row to a storefront review", () => {
  assert.deepEqual(reviewRowToReview(row, ["product-1"]), {
    id: "r-1",
    rating: 5,
    text: "Красивая вещь",
    date: "2026-09-03T17:30:58.000Z",
    reviewerName: "Галина П.",
    productOfferId: "BELT_003",
    productTitle: "Пояс",
    productIds: ["product-1"],
    photos: row.photos,
    videos: row.videos,
    source: "ozon",
  });
});

test("a workshop review keeps its workshop", () => {
  const review = reviewRowToReview({
    ...row,
    source: "site",
    workshopSlug: "elka-makrame",
    userId: "u-1",
  });
  assert.equal(review.workshopSlug, "elka-makrame");
});

test("a review without links belongs to no product", () => {
  assert.deepEqual(reviewRowToReview(row).productIds, []);
});

test("hidden photos and videos never reach the storefront", () => {
  const review = reviewRowToReview({ ...row, showPhotos: false });
  assert.deepEqual(review.photos, []);
  assert.deepEqual(review.videos, []);
});

test("a review without a product has no offer id", () => {
  const review = reviewRowToReview({
    ...row,
    productOfferId: null,
    productTitle: null,
  });
  assert.equal(review.productOfferId, undefined);
  assert.equal(review.productTitle, undefined);
});
