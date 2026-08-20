import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { finalizeNote } from "@/lib/finalize";
import { resolveFinalizeOverrides } from "@/lib/finalize/llm";
import { listSubjectLabels } from "@/lib/notes/queries";
import {
  parseRawTodos,
  parseStructuredBlocks,
} from "@/lib/structure/parse";

export const dynamic = "force-dynamic";

/**
 * Runs the finalization pass over a finished recording and returns the
 * artifacts. The client takes the finalized note it gets back and posts it
 * to `POST /api/notes`, which is what writes the note itself to the
 * database — this route only reads the user's existing subject labels (so
 * classification can reuse one instead of always minting a new one).
 *
 * When a Groq text key is configured, title, summary and tags are generated
 * by the model (falling back to the extractive stubs per-artifact on any
 * failure); with no key the pass runs entirely on the stubs.
 */

/** Roughly 12 hours of speech; past this something is wrong with the client. */
const MAX_TRANSCRIPT_CHARS = 400_000;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { error: "Please sign in to finish this note." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "We couldn't read that recording. Please try again." },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "We couldn't read that recording. Please try again." },
      { status: 400 },
    );
  }

  const { transcript, blocks, todos } = body as Record<string, unknown>;

  if (typeof transcript !== "string") {
    return Response.json(
      { error: "This note has no transcript to finish." },
      { status: 400 },
    );
  }

  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return Response.json(
      {
        error:
          "This recording is too long to finish in one pass. Try splitting it into shorter notes.",
      },
      { status: 413 },
    );
  }

  try {
    const supabase = await createServerSupabaseClient();
    const existingSubjects = (await listSubjectLabels(supabase)).map((s) => s.label);

    const note = await finalizeNote(
      {
        transcript,
        blocks: parseStructuredBlocks(blocks),
        todos: parseRawTodos(todos),
        existingSubjects,
      },
      resolveFinalizeOverrides(),
    );

    return Response.json({ note });
  } catch (error) {
    console.error("Note finalization failed", error);
    return Response.json(
      { error: "We couldn't finish this note. Your transcript is safe — try again." },
      { status: 500 },
    );
  }
}
