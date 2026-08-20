import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { getNote } from "@/lib/notes/queries";
import { getCachedSummary, saveSummary } from "@/lib/notes/summaries";
import { generateSummary, SUMMARY_MODES, type SummaryMode } from "@/lib/structure/summary";

export const dynamic = "force-dynamic";

/**
 * GET fetches (or generates and caches) one summary mode for a note. The
 * cache in `note_summaries` means switching tabs never re-triggers a Haiku
 * call once a mode has been generated once — pass `?regenerate=1` to bypass
 * it (used when recording stops, to replace the rough live summary with a
 * properly-generated one in the user's default mode).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ noteId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const { noteId } = await params;
  const url = new URL(request.url);
  const modeParam = url.searchParams.get("mode");
  const regenerate = url.searchParams.get("regenerate") === "1";

  if (!modeParam || !SUMMARY_MODES.includes(modeParam as SummaryMode)) {
    return Response.json(
      { error: `mode must be one of: ${SUMMARY_MODES.join(", ")}.` },
      { status: 400 },
    );
  }
  const mode = modeParam as SummaryMode;

  try {
    const supabase = await createServerSupabaseClient();
    const note = await getNote(supabase, noteId);
    if (!note) {
      return Response.json({ error: "Note not found." }, { status: 404 });
    }

    if (!regenerate) {
      const cached = await getCachedSummary(supabase, noteId, mode);
      if (cached) {
        return Response.json({ mode, content: cached, cached: true });
      }
    }

    const transcriptBlock = note.blocks.find((block) => block.type === "transcript");
    const transcript = transcriptBlock && "text" in transcriptBlock.content
      ? transcriptBlock.content.text
      : "";

    if (!transcript.trim()) {
      return Response.json(
        { error: "This note has no transcript to summarize yet." },
        { status: 422 },
      );
    }

    const content = await generateSummary(mode, transcript);
    await saveSummary(supabase, noteId, mode, content);

    return Response.json({ mode, content, cached: false });
  } catch (error) {
    console.error("Failed to load note summary", error);
    return Response.json(
      { error: "We couldn't load that summary. Please try again." },
      { status: 500 },
    );
  }
}
