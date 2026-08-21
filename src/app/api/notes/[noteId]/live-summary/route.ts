import { getCurrentUser } from "@/lib/supabase/server";
import { createLiveSummarize } from "@/lib/structure/summary";

export const dynamic = "force-dynamic";

const liveSummarize = createLiveSummarize();

/**
 * POST generates the cheap, debounced live summary shown on the Summary tab
 * while a note is actively recording. Kept as its own route (rather than
 * reusing the cached GET /summary route) because this is never cached and
 * never one of the four detail-level modes — see createLiveSummarize in
 * src/lib/structure/summary.ts for the cost-sensitive Haiku call itself.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { transcript } = (body ?? {}) as Record<string, unknown>;
  if (typeof transcript !== "string" || !transcript.trim()) {
    return Response.json({ error: "transcript is required." }, { status: 400 });
  }

  const summary = await liveSummarize(transcript);
  return Response.json({ summary });
}
