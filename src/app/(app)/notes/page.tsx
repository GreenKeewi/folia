import { redirect } from "next/navigation";
import { getCurrentUser, createServerSupabaseClient } from "@/lib/supabase/server";
import { SIGN_IN_PATH } from "@/lib/auth/routes";
import { listFolders, listNotes } from "@/lib/notes/queries";
import { GalleryPage } from "@/components/notes/gallery-page";

// Branches on the session and reads user-scoped data, so it must never be
// prerendered.
export const dynamic = "force-dynamic";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<{ tags?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect(SIGN_IN_PATH);
  }

  const { tags } = await searchParams;
  const tagsParam = Array.isArray(tags) ? tags.join(",") : (tags ?? "");
  const selectedTags = tagsParam.split(",").filter(Boolean);

  const supabase = await createServerSupabaseClient();
  const [notes, folders] = await Promise.all([
    listNotes(supabase, { tagLabels: selectedTags }),
    listFolders(supabase),
  ]);

  return (
    <GalleryPage
      key={selectedTags.join(",")}
      initialNotes={notes}
      folders={folders}
      selectedTags={selectedTags}
    />
  );
}
