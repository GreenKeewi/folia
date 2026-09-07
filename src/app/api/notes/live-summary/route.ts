import { getCurrentUser } from "@/lib/supabase/server";
import { generateSummaryStub } from "@/lib/finalize/generators";
import { resolveFinalizeOverrides } from "@/lib/finalize/llm";

export const dynamic = "force-dynamic";

/**
 * Regenerates the in-progress summary shown on the recording screen. Kept as
 * its own endpoint (rather than reusing `/api/notes/finalize`) because it
 * runs repeatedly on a debounce timer over a still-growing transcript, not
 * once at the end of a session.
 *
 * Reuses the same Groq-backed generator as the finalization pass —
 * `resolveFinalizeOverrides().generateSummary` — so a live summary and the
 * final one are produced the same way, and this route inherits its
 * stub-on-failure fallback for free.
 */

/** Same ceiling as `/api/notes/finalize`; a live transcript is a prefix of it. */
const MAX_TRANSCRIPT_CHARS = 400_000;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { error: "Please sign in to keep recording." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "We couldn't read that transcript." },
      { status: 400 },
    );
  }

  if (typeof body !== "object" || body === null) {
    return Response.json(
      { error: "We couldn't read that transcript." },
      { status: 400 },
    );
  }

  const { transcript } = body as Record<string, unknown>;

  if (typeof transcript !== "string" || !transcript.trim()) {
    return Response.json(
      { error: "There's nothing to summarize yet." },
      { status: 400 },
    );
  }

  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return Response.json(
      { error: "This recording is too long to summarize in one pass." },
      { status: 413 },
    );
  }

  try {
    const generateSummary =
      resolveFinalizeOverrides().generateSummary ?? generateSummaryStub;
    const summary = await generateSummary({ transcript });
    return Response.json({ summary });
  } catch (error) {
    // generateSummary already falls back to the stub internally, so this is
    // only reached if the stub itself throws, which it does not — kept as a
    // last resort so the recording screen never sees an unhandled 500 here.
    console.error("Live summary failed", error);
    return Response.json({ summary: await generateSummaryStub({ transcript }) });
  }
}
