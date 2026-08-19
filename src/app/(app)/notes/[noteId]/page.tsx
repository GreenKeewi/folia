import { notFound, redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { getNote, markNoteOpened } from "@/lib/notes/queries";
import { NoteEditorPage } from "@/components/notes/note-editor-page";

export const dynamic = "force-dynamic";

export default async function NotePage({
  params,
}: {
  params: Promise<{ noteId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const { noteId } = await params;
  const supabase = await createServerSupabaseClient();
  const note = await getNote(supabase, noteId);

  if (!note) {
    notFound();
  }

  await markNoteOpened(supabase, noteId);

  return <NoteEditorPage note={note} />;
}
