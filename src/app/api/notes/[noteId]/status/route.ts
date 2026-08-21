import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Lightweight poll target for a note whose audio upload is still processing.
 * Deliberately returns only the status fields (not the full note) so the
 * client can poll cheaply while `POST /api/notes/upload`'s background job
 * runs.
 */
export async function GET(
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
    const { data, error } = await supabase
      .from("notes")
      .select("status, processing_error")
      .eq("id", noteId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return Response.json({ error: "Note not found." }, { status: 404 });

    const row = data as { status: string; processing_error: string | null };
    return Response.json({ status: row.status, processingError: row.processing_error });
  } catch (error) {
    console.error("Note status lookup failed", error);
    return Response.json(
      { error: "We couldn't check on this note. Please try again." },
      { status: 500 },
    );
  }
}
