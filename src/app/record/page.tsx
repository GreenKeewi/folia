import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { RecordScreen } from "@/components/record/record-screen";

// Branches on the session, so it must never be prerendered — without Supabase
// env vars at build time the lookup would bake in an unauthenticated result.
export const dynamic = "force-dynamic";

export default async function RecordPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  return <RecordScreen />;
}
