import { getSession } from "@/lib/auth/session";
import { MiniAppHome } from "./home-client";
import { MiniAppLogin } from "./miniapp-login";

export const dynamic = "force-dynamic";

export default async function MiniAppPage() {
  const session = await getSession();
  if (!session) return <MiniAppLogin callbackPath="/miniapp" />;
  return (
    <MiniAppHome
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
      }}
    />
  );
}
