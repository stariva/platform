import { expect, mock, test } from "bun:test";

// Importing the router creates a pool; this test only uses the injected storage.
const originalUrl = process.env.POSTGRES_URL;
process.env.POSTGRES_URL ??=
  "postgres://postgres@localhost/workshop_video_url_test";
const { createVideoDownloadUrl } = await import("./video-url");
if (originalUrl === undefined) delete process.env.POSTGRES_URL;

test("videoUrl signs the source video as a short-lived attachment", async () => {
  const getDownloadUrl = mock(
    async () => "https://storage.example.test/signed",
  );
  const key = "workshops/poyas-makrame-serdce/poyas-makrame-serdce-1.mp4";
  await expect(
    createVideoDownloadUrl(key, {
      isStorageConfigured: () => true,
      getDownloadUrl,
    }),
  ).resolves.toEqual({
    fileName: "poyas-makrame-serdce-1.mp4",
    url: "https://storage.example.test/signed",
  });
  expect(getDownloadUrl).toHaveBeenCalledWith(key, {
    expiresIn: 300,
    downloadFileName: "poyas-makrame-serdce-1.mp4",
  });
});

test("videoUrl reports an unconfigured storage", async () => {
  const getDownloadUrl = mock(
    async () => "https://storage.example.test/signed",
  );
  await expect(
    createVideoDownloadUrl("workshops/course/lesson.mp4", {
      isStorageConfigured: () => false,
      getDownloadUrl,
    }),
  ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(getDownloadUrl).not.toHaveBeenCalled();
});
