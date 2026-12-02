import { getSession } from "@/lib/auth/session";
import { MiniAppLogin } from "../../miniapp-login";
import { MiniAppCourse } from "./course-client";

export const dynamic = "force-dynamic";

export default async function MiniAppCoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const session = await getSession();
  if (!session)
    return <MiniAppLogin callbackPath={`/miniapp/workshops/${slug}`} />;
  return <MiniAppCourse slug={slug} />;
}
