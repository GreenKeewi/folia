"use client";

import type { Folder, NoteSummary } from "@/lib/notes/queries";
import { NotesGallery } from "./gallery";

export function GalleryPage({
  initialNotes,
  folders,
  selectedTags,
}: {
  initialNotes: NoteSummary[];
  folders: Folder[];
  selectedTags: string[];
}) {
  return (
    <NotesGallery
      initialNotes={initialNotes}
      folders={folders}
      selectedTags={selectedTags}
      onCreateFolder={async (name) => {
        const response = await fetch("/api/folders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name }),
        });
        const body = (await response.json()) as { folder?: Folder; error?: string };
        if (!response.ok || !body.folder) {
          throw new Error(body.error ?? "Could not create folder.");
        }
        return body.folder;
      }}
      deleteNote={async (noteId) => {
        const response = await fetch(`/api/notes/${noteId}`, {
          method: "DELETE",
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(body.error ?? "Could not delete note.");
        }
      }}
    />
  );
}
