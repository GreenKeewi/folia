import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { listNotes } from "@/lib/notes/queries";

export const dynamic = "force-dynamic";

/** Backs the gallery's tag chip filters and full-text search box. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const url = new URL(request.url);
  const folderId = url.searchParams.get("folderId");
  const search = url.searchParams.get("q") ?? "";
  const tagLabels = url.searchParams.getAll("tag");

  try {
    const supabase = await createServerSupabaseClient();
    const notes = await listNotes(supabase, { folderId, search, tagLabels });
    return Response.json({ notes });
  } catch (error) {
    console.error("Note search failed", error);
    return Response.json(
      { error: "We couldn't load your notes. Please try again." },
      { status: 500 },
    );
  }
}
