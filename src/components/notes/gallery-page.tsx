"use client";

import type { Folder, NoteSummary, SubjectOption, DurationBucket } from "@/lib/notes/queries";
import { NotesGallery } from "./gallery";

export interface GalleryFilters {
  subjectId: string | null;
  durationBucket: DurationBucket | null;
  recentlyEdited: boolean;
  unreadOnly: boolean;
}

export function GalleryPage({
  initialNotes,
  folders,
  subjects,
  filters,
}: {
  initialNotes: NoteSummary[];
  folders: Folder[];
  subjects: SubjectOption[];
  filters: GalleryFilters;
}) {
  return (
    <NotesGallery
      initialNotes={initialNotes}
      folders={folders}
      subjects={subjects}
      filters={filters}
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
