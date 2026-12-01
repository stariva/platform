import { ORPCError } from "@orpc/server";
import { account } from "../procedures";
import {
  canWatchCourse,
  hasAccess,
  lessonExists,
  upsertLessonProgress,
} from "../services/course-access";
import {
  getLatestRelease,
  getLessonDetails,
  listCatalogCourses,
  listMobileCourses,
  saveLessonChecklist as saveChecklist,
} from "../services/mobile-courses";
import {
  getWorkshopReview,
  saveWorkshopReview as saveReview,
} from "../services/workshop-reviews";

const setPassword = account.setPassword.handler(
  async ({ input, context, errors }) => {
    const result = await context.services.account.setPassword(input, {
      headers: context.headers,
    });
    if (result.status === "unauthorized") throw new ORPCError("UNAUTHORIZED");
    if (result.status === "failed") {
      if (result.statusCode === 429) {
        throw new ORPCError("TOO_MANY_REQUESTS", { message: result.message });
      }
      throw errors.PASSWORD_SET_FAILED({ message: result.message });
    }
  },
);

const workshopAccess = account.workshopAccess.handler(
  async ({ input, context }) => {
    if (!context.session) return { authenticated: false, owned: false };
    return {
      authenticated: true,
      owned: await hasAccess(context.session.user.id, input.slug),
    };
  },
);

const saveLessonProgress = account.saveLessonProgress.handler(
  async ({ input, context, errors }) => {
    const user = context.session?.user;
    if (!user) throw new ORPCError("UNAUTHORIZED");
    if (!(await lessonExists(input.slug, input.lessonId))) {
      throw errors.LESSON_NOT_FOUND();
    }
    // Прогресс сохраняем владельцам курса и админу, который проверяет уроки
    if (!(await canWatchCourse(user.id, input.slug))) {
      throw new ORPCError("FORBIDDEN");
    }
    await upsertLessonProgress({
      userId: user.id,
      workshopSlug: input.slug,
      lessonId: input.lessonId,
      positionSeconds: input.positionSeconds,
      durationSeconds: input.durationSeconds,
      completed: input.completed,
    });
  },
);

const myCourses = account.myCourses.handler(async ({ context }) => {
  const user = context.session?.user;
  if (!user) throw new ORPCError("UNAUTHORIZED");
  return listMobileCourses(user.id);
});

const catalogCourses = account.catalogCourses.handler(() =>
  listCatalogCourses(),
);

const lessonDetails = account.lessonDetails.handler(
  async ({ input, context, errors }) => {
    const result = await getLessonDetails({
      userId: context.session?.user.id ?? null,
      ...input,
    });
    switch (result.status) {
      case "ok":
        return result.details;
      case "not_found":
        throw errors.LESSON_NOT_FOUND();
      case "unauthorized":
        throw new ORPCError("UNAUTHORIZED");
      case "forbidden":
        throw new ORPCError("FORBIDDEN");
    }
  },
);

const saveLessonChecklist = account.saveLessonChecklist.handler(
  async ({ input, context, errors }) => {
    const user = context.session?.user;
    if (!user) throw new ORPCError("UNAUTHORIZED");
    const result = await saveChecklist({ userId: user.id, ...input });
    if (result === "not_found") throw errors.LESSON_NOT_FOUND();
    if (result === "forbidden") throw new ORPCError("FORBIDDEN");
  },
);

const latestRelease = account.latestRelease.handler(() => getLatestRelease());

const lessonVideo = account.lessonVideo.handler(
  async ({ input, context, errors }) => {
    const result = await context.services.workshopFiles.signLessonVideo({
      ...input,
      userId: context.session?.user.id ?? null,
      headers: context.headers,
    });
    switch (result.status) {
      case "ok":
        return {
          url: result.url,
          type: result.type,
          expiresIn: result.expiresIn,
        };
      case "lesson_not_found":
        throw errors.LESSON_NOT_FOUND();
      case "video_not_uploaded":
        throw errors.VIDEO_NOT_UPLOADED();
      case "files_unavailable":
        throw errors.FILES_UNAVAILABLE();
      case "not_released":
        throw errors.LESSON_NOT_RELEASED({ message: result.message });
      case "rate_limited":
        throw errors.VIDEO_RATE_LIMITED();
      case "unauthorized":
        throw new ORPCError("UNAUTHORIZED");
      case "forbidden":
        throw new ORPCError("FORBIDDEN");
    }
  },
);

const materialUrl = account.materialUrl.handler(
  async ({ input, context, errors }) => {
    const result = await context.services.workshopFiles.signMaterial({
      ...input,
      userId: context.session?.user.id ?? null,
    });
    switch (result.status) {
      case "ok":
        return { url: result.url };
      case "not_found":
        throw errors.MATERIAL_NOT_FOUND();
      case "files_unavailable":
        throw errors.FILES_UNAVAILABLE();
      case "unauthorized":
        throw new ORPCError("UNAUTHORIZED");
      case "forbidden":
        throw new ORPCError("FORBIDDEN");
    }
  },
);

/** Страницы, где виден опубликованный отзыв о мастер-классе. */
function workshopReviewPages(slug: string): string[] {
  return [`/workshops/${slug}`, "/reviews"];
}

const workshopReview = account.workshopReview.handler(
  async ({ input, context }) => {
    const user = context.session?.user;
    if (!user) throw new ORPCError("UNAUTHORIZED");
    return getWorkshopReview(user.id, input.slug);
  },
);

const saveWorkshopReview = account.saveWorkshopReview.handler(
  async ({ input, context, errors }) => {
    const user = context.session?.user;
    if (!user) throw new ORPCError("UNAUTHORIZED");
    // Отзыв оставляет только купивший: админ без покупки — тоже нет
    if (!(await hasAccess(user.id, input.slug))) {
      throw new ORPCError("FORBIDDEN");
    }

    const result = await saveReview({
      userId: user.id,
      workshopSlug: input.slug,
      rating: input.rating,
      text: input.text,
      reviewerName: input.reviewerName,
      keepPhotos: input.keepPhotos,
      photos: input.photos,
    });
    switch (result.status) {
      case "not_found":
        throw new ORPCError("FORBIDDEN");
      case "photo_invalid":
        throw errors.REVIEW_PHOTO_INVALID();
      case "unavailable":
        throw errors.REVIEW_UNAVAILABLE();
    }

    // Правка снимает отзыв с сайта до проверки — убираем его со страниц
    if (result.wasPublished) {
      context.services.revalidatePaths(workshopReviewPages(input.slug));
    }
    // Серия правок подряд — одно сообщение мастеру, а не по одному на каждую
    if (result.notify)
      context.services.notifyWorkshopReview({
        workshopSlug: input.slug,
        workshopTitle: result.workshopTitle,
        email: user.email,
        created: result.created,
        review: result.review,
      });
    return result.review;
  },
);

export const accountRouter = {
  setPassword,
  catalogCourses,
  workshopAccess,
  myCourses,
  lessonDetails,
  saveLessonChecklist,
  latestRelease,
  saveLessonProgress,
  lessonVideo,
  materialUrl,
  workshopReview,
  saveWorkshopReview,
};
