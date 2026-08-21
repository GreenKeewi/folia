import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { saveFinalizedNote, SaveNoteError } from "@/lib/notes/save";
import type { FinalizedNote } from "@/lib/finalize/types";
import type { StructuredBlock } from "@/components/record/types";
import type { LostSegment } from "@/lib/notes/types";

export const dynamic = "force-dynamic";

/**
 * Persists a note that has already been through `/api/notes/finalize`. Kept
 * as a separate step (rather than folded into finalize) so a slow or flaky
 * save never has to re-run the LLM finalization pass — the client can retry
 * this endpoint alone with the same finalized artifacts.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { error: "Please sign in to save this note." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "We couldn't read that note. Please try again." },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "We couldn't read that note. Please try again." },
      { status: 400 },
    );
  }

  const {
    transcript,
    blocks,
    finalizedNote,
    lostSegments,
    durationSeconds,
    audioUrl,
    folderId,
    noteId,
  } = body as Record<string, unknown>;

  if (typeof transcript !== "string" || !isFinalizedNote(finalizedNote)) {
    return Response.json(
      { error: "This note is missing content and can't be saved." },
      { status: 400 },
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const result = await saveFinalizedNote(supabase, {
      userId: user.id,
      transcript,
      blocks: Array.isArray(blocks) ? (blocks as StructuredBlock[]) : [],
      finalizedNote,
      lostSegments: isLostSegmentArray(lostSegments) ? lostSegments : undefined,
      durationSeconds:
        typeof durationSeconds === "number" ? durationSeconds : undefined,
      audioUrl: typeof audioUrl === "string" ? audioUrl : null,
      folderId: typeof folderId === "string" ? folderId : null,
      noteId: typeof noteId === "string" ? noteId : undefined,
    });

    return Response.json(result);
  } catch (error) {
    console.error("Note save failed", error);
    const message =
      error instanceof SaveNoteError
        ? error.message
        : "We couldn't save this note. Your transcript is still on screen — try again.";
    return Response.json({ error: message }, { status: 500 });
  }
}

function isLostSegmentArray(value: unknown): value is LostSegment[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as { start: unknown }).start === "number" &&
        ((entry as { end: unknown }).end === null ||
          typeof (entry as { end: unknown }).end === "number") &&
        typeof (entry as { reason: unknown }).reason === "string",
    )
  );
}

function isFinalizedNote(value: unknown): value is FinalizedNote {
  return (
    typeof value === "object" &&
    value !== null &&
    "todos" in value &&
    Array.isArray((value as { todos: unknown }).todos)
  );
}
