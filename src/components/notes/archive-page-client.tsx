"use client";

import type { NoteSummary } from "@/lib/notes/queries";
import { requestUnarchiveNote } from "@/lib/notes/client";
import { ArchiveGallery } from "./archive-gallery";

export function ArchivePageClient({ initialNotes }: { initialNotes: NoteSummary[] }) {
  return (
    <ArchiveGallery
      initialNotes={initialNotes}
      restoreNote={(noteId) => requestUnarchiveNote(noteId)}
      deleteNoteForever={async (noteId) => {
        const response = await fetch(`/api/notes/${noteId}`, { method: "DELETE" });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? "Could not delete note.");
        }
      }}
    />
  );
}
