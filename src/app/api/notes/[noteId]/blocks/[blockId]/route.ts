import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { updateNoteBlockContent } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ noteId: string; blockId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const { blockId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const { content } = (body ?? {}) as Record<string, unknown>;
  if (typeof content !== "object" || content === null) {
    return Response.json({ error: "Nothing to save." }, { status: 400 });
  }

  try {
    const supabase = await createServerSupabaseClient();
    await updateNoteBlockContent(supabase, blockId, content);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Note block update failed", error);
    return Response.json(
      { error: "We couldn't save that change. Please try again." },
      { status: 500 },
    );
  }
}
