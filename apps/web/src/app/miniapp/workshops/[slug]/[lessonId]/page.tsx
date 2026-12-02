import { getSession } from "@/lib/auth/session";
import { MiniAppLogin } from "../../../miniapp-login";
import { MiniAppLesson } from "./lesson-client";

export const dynamic = "force-dynamic";

export default async function MiniAppLessonPage({
  params,
}: {
  params: Promise<{ slug: string; lessonId: string }>;
}) {
  const { slug, lessonId } = await params;
  const session = await getSession();
  if (!session) {
    return (
      <MiniAppLogin callbackPath={`/miniapp/workshops/${slug}/${lessonId}`} />
    );
  }
  return (
    <MiniAppLesson
      slug={slug}
      lessonId={lessonId}
      watermark={session.user.email}
    />
  );
}
