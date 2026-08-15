"use client";

import type { Folder, NoteSummary } from "@/lib/notes/queries";
import { NotesGallery } from "./gallery";

export function GalleryPage({
  initialNotes,
  folders,
}: {
  initialNotes: NoteSummary[];
  folders: Folder[];
}) {
  return (
    <NotesGallery
      initialNotes={initialNotes}
      folders={folders}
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
    />
  );
}
