"use client";

import { useCallback, useState } from "react";
import type { NoteSummary } from "@/lib/notes/queries";
import { IconRestore, IconTrash, IconX } from "@/components/icons";

export interface ArchiveGalleryProps {
  initialNotes: NoteSummary[];
  /** Restores an archived note server-side; resolves once it's active again. */
  restoreNote: (noteId: string) => Promise<void>;
  /** Permanently deletes an archived note server-side. */
  deleteNoteForever: (noteId: string) => Promise<void>;
}

/** How long the armed "Delete forever?" state stays clickable before disarming. */
const DELETE_ARM_TIMEOUT_MS = 4000;

/**
 * The archive view. Deliberately simpler than the main gallery — no
 * folder/subject/duration filters, since those are for finding notes you're
 * actively using; the archive is a short list you're either restoring from
 * or clearing out. Every card offers Restore (one click, reversible) and
 * Delete forever (arm-then-confirm, since it bypasses the retention window).
 */
export function ArchiveGallery({
  initialNotes,
  restoreNote,
  deleteNoteForever,
}: ArchiveGalleryProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [armedId, setArmedId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);

  const handleRestore = useCallback(
    (noteId: string) => {
      const snapshot = notes;
      setErrorId(null);
      setRestoringId(noteId);
      setNotes((prev) => prev.filter((note) => note.id !== noteId));
      restoreNote(noteId)
        .catch(() => {
          setNotes(snapshot);
          setErrorId(noteId);
        })
        .finally(() => setRestoringId(null));
    },
    [notes, restoreNote],
  );

  const handleDeleteForever = useCallback(
    (noteId: string) => {
      const snapshot = notes;
      setErrorId(null);
      setDeletingId(noteId);
      setArmedId(null);
      setNotes((prev) => prev.filter((note) => note.id !== noteId));
      deleteNoteForever(noteId)
        .catch(() => {
          setNotes(snapshot);
          setErrorId(noteId);
        })
        .finally(() => setDeletingId(null));
    },
    [notes, deleteNoteForever],
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-24 pt-6 sm:pt-10">
      <div className="mt-8">
        <h1 className="font-serif text-3xl tracking-[-0.01em] text-stone-900">Archive</h1>
        <p className="tnum mt-1 text-sm text-stone-400">
          {notes.length} archived note{notes.length === 1 ? "" : "s"}
        </p>

        {notes.length === 0 ? (
          <div className="mt-16 text-center">
            <p className="font-serif text-xl italic text-stone-400">Nothing archived yet.</p>
            <p className="mt-2 text-sm text-stone-500">
              Archived notes are kept here until their retention period ends.
            </p>
          </div>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {notes.map((note) => (
              <li
                key={note.id}
                className="flex h-full flex-col rounded-2xl border border-border-default bg-canvas-raised p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
              >
                <p className="line-clamp-2 min-w-0 break-words font-serif text-lg leading-snug text-stone-900">
                  {note.title || "Untitled note"}
                </p>
                {note.snippet && (
                  <p className="mt-2 line-clamp-3 flex-1 font-note text-sm leading-relaxed text-stone-600">
                    {note.snippet}
                  </p>
                )}
                <p className="tnum mt-4 text-xs text-stone-400">
                  Archived {formatDate(note.archivedAt ?? note.createdAt)}
                </p>

                {errorId === note.id ? (
                  <p role="alert" className="mt-3 text-xs text-red-700">
                    That didn&rsquo;t work — the note is still here. Try again.
                  </p>
                ) : (
                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRestore(note.id)}
                      disabled={restoringId === note.id}
                      className="inline-flex items-center gap-1 rounded-full border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors duration-200 ease-out hover:border-sage-400 hover:text-sage-800 disabled:opacity-60"
                    >
                      <IconRestore className="h-3.5 w-3.5" />
                      {restoringId === note.id ? "Restoring…" : "Restore"}
                    </button>

                    {armedId === note.id ? (
                      <span className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteForever(note.id)}
                          disabled={deletingId === note.id}
                          className="rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm transition-all duration-200 ease-out hover:bg-red-700 disabled:opacity-60"
                        >
                          {deletingId === note.id ? "Deleting…" : "Confirm"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setArmedId(null)}
                          aria-label="Cancel delete"
                          className="grid h-6 w-6 place-items-center rounded-full text-stone-400 transition-colors duration-200 ease-out hover:bg-stone-100 hover:text-stone-600"
                        >
                          <IconX className="h-3 w-3" />
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setArmedId(note.id)}
                        aria-label={`Delete note ${note.title || "Untitled note"} forever`}
                        className="inline-flex items-center gap-1 rounded-full text-xs text-stone-400 transition-colors duration-200 ease-out hover:bg-red-50 hover:text-red-600"
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                        Delete forever
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
