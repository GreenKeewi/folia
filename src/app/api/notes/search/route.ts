import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { listNotes, type DurationBucket, type NoteStatus } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

const DURATION_BUCKETS: readonly DurationBucket[] = ["short", "medium", "long"];
const NOTE_STATUSES: readonly NoteStatus[] = ["active", "archived", "all"];

/** Backs the notes filter bar (Duration, Subject, Recently edited, Unread) and full-text search box. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const url = new URL(request.url);
  const folderId = url.searchParams.get("folderId");
  const search = url.searchParams.get("q") ?? "";
  const subjectId = url.searchParams.get("subject");
  const durationParam = url.searchParams.get("duration");
  const durationBucket = DURATION_BUCKETS.includes(durationParam as DurationBucket)
    ? (durationParam as DurationBucket)
    : null;
  const recentlyEdited = url.searchParams.get("edited") === "1";
  const unreadOnly = url.searchParams.get("unread") === "1";
  const statusParam = url.searchParams.get("status");
  const status = NOTE_STATUSES.includes(statusParam as NoteStatus)
    ? (statusParam as NoteStatus)
    : "active";

  try {
    const supabase = await createServerSupabaseClient();
    const notes = await listNotes(supabase, {
      folderId,
      search,
      subjectId,
      durationBucket,
      recentlyEdited,
      unreadOnly,
      status,
    });
    return Response.json({ notes });
  } catch (error) {
    console.error("Note search failed", error);
    return Response.json(
      { error: "We couldn't load your notes. Please try again." },
      { status: 500 },
    );
  }
}
