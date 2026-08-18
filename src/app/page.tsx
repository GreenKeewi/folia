import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { POST_LOGIN_PATH } from "@/lib/auth/routes";
import { LandingPage } from "@/components/landing-page";
import { AuthHashRedirect } from "@/components/auth-hash-redirect";

// Branches on the session, so it must never be prerendered — without Supabase
// env vars at build time the lookup would bake in an unauthenticated result.
export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();

  if (user) {
    redirect(POST_LOGIN_PATH);
  }

  return (
    <>
      <AuthHashRedirect />
      <LandingPage />
    </>
  );
}
