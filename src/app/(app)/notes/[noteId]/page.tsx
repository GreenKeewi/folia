import { notFound, redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { getNote, markNoteOpened } from "@/lib/notes/queries";
import { getUserSettings } from "@/lib/settings/queries";
import { NoteEditorPage } from "@/components/notes/note-editor-page";

export const dynamic = "force-dynamic";

export default async function NotePage({
  params,
  searchParams,
}: {
  params: Promise<{ noteId: string }>;
  searchParams: Promise<{ record?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const { noteId } = await params;
  const { record } = await searchParams;
  const supabase = await createServerSupabaseClient();
  const note = await getNote(supabase, noteId);

  if (!note) {
    notFound();
  }

  const { alreadyOpened } = await markNoteOpened(supabase, noteId);
  const settings = await getUserSettings(supabase, user.id);

  return (
    <NoteEditorPage
      note={note}
      recordMode={record === "1"}
      defaultSummaryMode={settings.defaultSummaryMode}
      defaultTab={alreadyOpened ? "summary" : "transcript"}
    />
  );
}
