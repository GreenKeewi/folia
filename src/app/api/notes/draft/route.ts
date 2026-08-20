import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { createDraftNote } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

/**
 * Creates an empty note row up front so "New note" can navigate straight
 * into `/notes/[noteId]` in recording mode. The finalized save
 * (`POST /api/notes`) fills this row in later via UPDATE.
 */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { error: "Please sign in to create a note." },
      { status: 401 },
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { id } = await createDraftNote(supabase, user.id);
    return Response.json({ noteId: id });
  } catch (error) {
    console.error("Draft note creation failed", error);
    return Response.json(
      { error: "We couldn't start a new note. Please try again." },
      { status: 500 },
    );
  }
}
