import { redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { listNotes } from "@/lib/notes/queries";
import { ArchivePageClient } from "@/components/notes/archive-page-client";

export const dynamic = "force-dynamic";

export default async function ArchivePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const supabase = await createServerSupabaseClient();
  const notes = await listNotes(supabase, { status: "archived" });

  return <ArchivePageClient initialNotes={notes} />;
}
