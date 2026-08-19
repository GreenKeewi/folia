import { redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import {
  listFolders,
  listNotes,
  listSubjectLabels,
  type DurationBucket,
} from "@/lib/notes/queries";
import { GalleryPage } from "@/components/notes/gallery-page";

export const dynamic = "force-dynamic";

const DURATION_BUCKETS: readonly DurationBucket[] = ["short", "medium", "long"];

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{
    subject?: string;
    duration?: string;
    edited?: string;
    unread?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const params = await searchParams;
  const subjectId = params.subject ?? null;
  const durationBucket = DURATION_BUCKETS.includes(params.duration as DurationBucket)
    ? (params.duration as DurationBucket)
    : null;
  const recentlyEdited = params.edited === "1";
  const unreadOnly = params.unread === "1";

  const supabase = await createServerSupabaseClient();
  const [notes, folders, subjects] = await Promise.all([
    listNotes(supabase, { subjectId, durationBucket, recentlyEdited, unreadOnly }),
    listFolders(supabase),
    listSubjectLabels(supabase),
  ]);

  return (
    <GalleryPage
      initialNotes={notes}
      folders={folders}
      subjects={subjects}
      filters={{ subjectId, durationBucket, recentlyEdited, unreadOnly }}
    />
  );
}
