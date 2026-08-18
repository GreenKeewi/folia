import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { deleteNote, updateNoteTitle } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ noteId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const { noteId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const { title } = (body ?? {}) as Record<string, unknown>;
  if (typeof title !== "string" || !title.trim()) {
    return Response.json({ error: "Give this note a title." }, { status: 400 });
  }

  try {
    const supabase = await createServerSupabaseClient();
    await updateNoteTitle(supabase, noteId, title.trim());
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Note title update failed", error);
    return Response.json(
      { error: "We couldn't save that change. Please try again." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ noteId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const { noteId } = await params;

  try {
    const supabase = await createServerSupabaseClient();
    await deleteNote(supabase, noteId);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Note delete failed", error);
    return Response.json(
      { error: "We couldn't delete that note. Please try again." },
      { status: 500 },
    );
  }
}
