import { createServerSupabaseClient, getCurrentUser } from "@/lib/supabase/server";
import { archiveNote, unarchiveNote } from "@/lib/notes/queries";
import { getUserSettings } from "@/lib/settings/queries";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ noteId: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const { noteId } = await params;

  try {
    const supabase = await createServerSupabaseClient();
    const settings = await getUserSettings(supabase, user.id);
    await archiveNote(supabase, noteId, settings.archiveRetentionDays);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Archive failed", error);
    return Response.json(
      { error: "We couldn't archive that note. Please try again." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Please sign in." }, { status: 401 });
  }

  const { noteId } = await params;

  try {
    const supabase = await createServerSupabaseClient();
    await unarchiveNote(supabase, noteId);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Unarchive failed", error);
    return Response.json(
      { error: "We couldn't restore that note. Please try again." },
      { status: 500 },
    );
  }
}
