import { expect, mock, test } from "bun:test";

const getDownloadUrl = mock(async () => "https://storage.example.test/signed");
mock.module("@stariva/storage", () => ({
  getDownloadUrl,
  isStorageConfigured: () => true,
  isWorkshopVideoKey: () => true,
}));

// Importing the router creates a pool; this test only uses the mocked storage.
const originalUrl = process.env.POSTGRES_URL;
process.env.POSTGRES_URL ??=
  "postgres://postgres@localhost/workshop_video_url_test";
const { videoUrl } = await import("./video-url");
if (originalUrl === undefined) delete process.env.POSTGRES_URL;

function request(key: string) {
  const handler = videoUrl["~orpc"].handler;
  return handler({
    context: {} as Parameters<typeof handler>[0]["context"],
    input: { key },
    path: [],
    procedure: videoUrl,
    errors: {},
    lastEventId: undefined,
  });
}

test("videoUrl signs the source video as a short-lived attachment", async () => {
  const key = "workshops/poyas-makrame-serdce/poyas-makrame-serdce-1.mp4";
  await expect(request(key)).resolves.toEqual({
    fileName: "poyas-makrame-serdce-1.mp4",
    url: "https://storage.example.test/signed",
  });
  expect(getDownloadUrl).toHaveBeenCalledWith(key, {
    expiresIn: 300,
    downloadFileName: "poyas-makrame-serdce-1.mp4",
  });
});
