"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Folder, NoteSummary } from "@/lib/notes/queries";
import { AppHeader } from "@/components/app-header";
import {
  IconMic,
  IconPlus,
  IconSearch,
  IconTrash,
  IconX,
} from "@/components/icons";

export interface NotesGalleryProps {
  initialNotes: NoteSummary[];
  folders: Folder[];
  /** Injectable so tests can swap the search/filter transport. */
  fetchNotes?: (params: {
    folderId: string | null;
    search: string;
  }) => Promise<NoteSummary[]>;
  onCreateFolder?: (name: string) => Promise<Folder>;
  /** Deletes a note server-side; resolves once the note is gone. */
  deleteNote?: (noteId: string) => Promise<void>;
}

const SEARCH_DEBOUNCE_MS = 250;

/** How long the armed "Delete?" state stays clickable before disarming. */
const DELETE_ARM_TIMEOUT_MS = 4000;

async function defaultFetchNotes(params: {
  folderId: string | null;
  search: string;
}): Promise<NoteSummary[]> {
  const query = new URLSearchParams();
  if (params.folderId) query.set("folderId", params.folderId);
  if (params.search) query.set("q", params.search);

  const response = await fetch(`/api/notes/search?${query.toString()}`);
  if (!response.ok) throw new Error("Could not load notes.");
  const body = (await response.json()) as { notes: NoteSummary[] };
  return body.notes;
}

/**
 * A note is a voice note first: the card leads with its waveform. The bars
 * sit still until the card is hovered or focused, then breathe — a voice
 * note should feel alive under the cursor, not permanently wiggling.
 */
function NoteWaveform({ seed }: { seed: string }) {
  const bars = useMemo(() => {
    let hash = 0;
    for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
    // Quantized to 2 decimals: Math.sin varies in low-order bits between
    // Node (SSR) and the browser, which would break hydration otherwise.
    return Array.from({ length: 20 }, (_, i) => {
      const v = Math.abs(Math.sin(hash * (i + 1) * 0.13));
      return Math.round((0.15 + v * 0.85) * 100) / 100;
    });
  }, [seed]);

  return (
    <span aria-hidden className="flex h-4 items-end gap-[2px] text-sage-400">
      {bars.map((v, i) => (
        <span
          key={i}
          className="folia-wave-bar w-[2px] rounded-full bg-current"
          style={{
            height: `${v * 100}%`,
            opacity: 0.5 + v * 0.5,
            animationDelay: `${(i % 5) * 140}ms`,
          }}
        />
      ))}
    </span>
  );
}

/** Placeholder grid shown while the first page of results is in flight. */
function NotesSkeleton() {
  return (
    <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <li
          key={i}
          className="h-44 rounded-2xl border border-stone-200/80 bg-canvas-raised p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
        >
          <div className="h-5 w-2/3 animate-pulse rounded-full bg-stone-100" />
          <div className="mt-5 space-y-2.5">
            <div className="h-3 w-full animate-pulse rounded-full bg-stone-100" />
            <div className="h-3 w-5/6 animate-pulse rounded-full bg-stone-100" />
            <div className="h-3 w-3/5 animate-pulse rounded-full bg-stone-100" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * A note card. The whole card is a link, so the delete control is a sibling
 * positioned over the card's corner — never nested inside the anchor. Delete
 * is two-step: the first click arms a confirm (auto-disarms after a beat),
 * the second click deletes. A failed delete restores the card instead of
 * vanishing the note into a void.
 */
function NoteCard({
  note,
  onDelete,
  deleting,
  onDismissError,
  error,
}: {
  note: NoteSummary;
  onDelete?: (noteId: string) => void;
  deleting: boolean;
  onDismissError: () => void;
  error: boolean;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const handle = setTimeout(() => setArmed(false), DELETE_ARM_TIMEOUT_MS);
    return () => clearTimeout(handle);
  }, [armed]);

  return (
    <li className="group/card relative">
      <a
        href={`/notes/${note.id}`}
        className="group flex h-full flex-col rounded-2xl border border-stone-200/80 bg-canvas-raised p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-sage-200 hover:shadow-[0_2px_4px_rgba(28,25,23,0.04),0_12px_28px_-12px_rgba(63,83,59,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600 active:scale-[0.99]"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="font-serif text-lg leading-snug text-stone-900">
            {note.title || "Untitled note"}
          </p>
          <NoteWaveform seed={note.id} />
        </div>
        {note.snippet && (
          <p className="mt-2 line-clamp-3 flex-1 font-note text-sm leading-relaxed text-stone-600">
            {note.snippet}
          </p>
        )}
        <div className="mt-4 flex items-end justify-between gap-3">
          <p className="tnum text-xs text-stone-400">
            {formatDate(note.createdAt)}
          </p>
          {note.tags.length > 0 && (
            <ul className="flex flex-wrap justify-end gap-1.5">
              {note.tags.slice(0, 3).map((tag) => (
                <li
                  key={tag}
                  className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[11px] text-sage-800 transition-colors duration-200 ease-out group-hover:bg-sage-200"
                >
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </div>
      </a>

      {onDelete && (
        <div className="absolute top-3 right-3">
          {error ? (
            <button
              type="button"
              onClick={onDismissError}
              className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-red-700 shadow-sm ring-1 ring-red-200 transition-colors duration-200 ease-out hover:bg-red-50"
            >
              Delete failed — tap to keep
            </button>
          ) : armed ? (
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onDelete(note.id)}
                disabled={deleting}
                className="rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm transition-all duration-200 ease-out hover:bg-red-700 active:scale-[0.97] disabled:opacity-60"
              >
                {deleting ? "Deleting…" : "Confirm"}
              </button>
              <button
                type="button"
                onClick={() => setArmed(false)}
                aria-label="Cancel delete"
                className="grid h-6 w-6 place-items-center rounded-full bg-white/95 text-stone-400 shadow-sm ring-1 ring-stone-200 transition-colors duration-200 ease-out hover:text-stone-600"
              >
                <IconX className="h-3 w-3" />
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setArmed(true)}
              aria-label={`Delete note ${note.title || "Untitled note"}`}
              className="grid h-6 w-6 place-items-center rounded-full bg-white/80 text-stone-400 opacity-0 shadow-sm transition-all duration-200 ease-out hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-red-400 group-hover/card:opacity-100"
            >
              <IconTrash className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function NotesGallery({
  initialNotes,
  folders,
  fetchNotes = defaultFetchNotes,
  onCreateFolder,
  deleteNote,
}: NotesGalleryProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderList, setFolderList] = useState(folders);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);

  // The server already delivered the first page; don't refetch (and flash
  // a loading state) on mount. Only search/folder changes trigger fetches.
  const skipInitialFetch = useRef(true);

  const runFetch = useCallback(
    (nextFolderId: string | null, nextSearch: string) => {
      setIsLoading(true);
      fetchNotes({ folderId: nextFolderId, search: nextSearch })
        .then((result) => {
          setNotes(result);
          setLoadError(false);
        })
        .catch(() => {
          // A failed load is not an empty library — say so instead of
          // pretending the user has no notes.
          setLoadError(true);
        })
        .finally(() => setIsLoading(false));
    },
    [fetchNotes],
  );

  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    const handle = setTimeout(() => {
      runFetch(folderId, search);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, folderId]);

  const activeFolderName = useMemo(
    () => folderList.find((f) => f.id === folderId)?.name ?? null,
    [folderList, folderId],
  );

  const handleCreateFolder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onCreateFolder || !newFolderName.trim()) return;
    const folder = await onCreateFolder(newFolderName.trim());
    setFolderList((prev) => [...prev, folder]);
    setNewFolderName("");
    setCreatingFolder(false);
  };

  // Optimistic removal: the card disappears immediately, and a server
  // rejection puts it back rather than leaving the user to wonder whether
  // the note they're staring at still exists.
  const handleDeleteNote = useCallback(
    (noteId: string) => {
      if (!deleteNote) return;
      const snapshot = notes;
      setFailedId(null);
      setDeletingId(noteId);
      setNotes((prev) => prev.filter((note) => note.id !== noteId));
      deleteNote(noteId)
        .catch(() => {
          setNotes(snapshot);
          setFailedId(noteId);
        })
        .finally(() => setDeletingId(null));
    },
    [deleteNote, notes],
  );

  return (
    <div className="mx-auto min-h-dvh w-full max-w-6xl px-6 pb-24 pt-6 sm:pt-10">
      <AppHeader />

      {/* Mobile: folders in a compact select; desktop: sidebar. */}
      {folderList.length > 0 && (
        <div className="mt-6 sm:hidden">
          <label htmlFor="folder-select" className="sr-only">
            Folders
          </label>
          <select
            id="folder-select"
            value={folderId ?? ""}
            onChange={(e) => setFolderId(e.target.value || null)}
            className="w-full max-w-56 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-sm text-stone-700 shadow-sm transition-colors duration-200 ease-out focus:border-sage-400 focus:outline-none"
          >
            <option value="">All notes</option>
            {folderList.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-8 flex gap-10">
        <aside className="hidden w-52 shrink-0 sm:block" aria-label="Folders">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
            Folders
          </h2>
          <ul className="mt-4 space-y-1">
            <li>
              <button
                type="button"
                onClick={() => setFolderId(null)}
                aria-current={folderId === null}
                className={`w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors duration-200 ease-out ${
                  folderId === null
                    ? "bg-sage-100 font-medium text-sage-900"
                    : "text-stone-600 hover:bg-stone-100"
                }`}
              >
                All notes
              </button>
            </li>
            {folderList.map((folder) => (
              <li key={folder.id}>
                <button
                  type="button"
                  onClick={() => setFolderId(folder.id)}
                  aria-current={folderId === folder.id}
                  className={`w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors duration-200 ease-out ${
                    folderId === folder.id
                      ? "bg-sage-100 font-medium text-sage-900"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {folder.name}
                </button>
              </li>
            ))}
          </ul>

          {onCreateFolder && (
            <div className="mt-4">
              {creatingFolder ? (
                <form onSubmit={handleCreateFolder} className="folia-fade space-y-2">
                  <label htmlFor="new-folder-name" className="sr-only">
                    Folder name
                  </label>
                  <input
                    id="new-folder-name"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name"
                    className="w-full rounded-lg border border-stone-200 px-2 py-1 text-sm transition-colors duration-200 ease-out focus:border-sage-400 focus:outline-none"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="rounded-lg bg-sage-600 px-2 py-1 text-xs font-medium text-white transition-colors duration-200 ease-out hover:bg-sage-700 active:scale-[0.98]"
                    >
                      Create
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatingFolder(false)}
                      className="rounded text-xs text-stone-500 transition-colors duration-200 ease-out hover:text-stone-700"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingFolder(true)}
                  className="group inline-flex items-center gap-1.5 rounded text-sm text-sage-700 transition-colors duration-200 ease-out hover:text-sage-900"
                >
                  <IconPlus className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:rotate-90" />
                  New folder
                </button>
              )}
            </div>
          )}
        </aside>

        <div className="min-w-0 flex-1" aria-busy={isLoading}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-serif text-3xl tracking-[-0.01em] text-stone-900">
                {activeFolderName ?? "Your notes"}
              </h1>
              <p className="tnum mt-1 text-sm text-stone-400">
                {isLoading
                  ? "Searching…"
                  : `${notes.length} note${notes.length === 1 ? "" : "s"}`}
              </p>
            </div>
            <a
              href="/record"
              className="group inline-flex items-center gap-2 rounded-full bg-sage-700 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.1),0_6px_16px_-8px_rgba(63,83,59,0.5)] transition-all duration-200 ease-out hover:bg-sage-800 hover:shadow-[0_1px_2px_rgba(28,25,23,0.1),0_8px_20px_-8px_rgba(63,83,59,0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-700 active:scale-[0.98]"
            >
              <IconMic className="h-3.5 w-3.5" />
              New note
            </a>
          </div>

          <div className="relative mt-6 max-w-md">
            <label htmlFor="notes-search" className="sr-only">
              Search notes
            </label>
            {isLoading ? (
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-stone-200 border-t-sage-600"
              />
            ) : (
              <IconSearch className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-stone-400" />
            )}
            <input
              id="notes-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your notes…"
              className="w-full rounded-full border border-stone-200 bg-white py-2 pr-10 pl-10 text-sm text-stone-800 shadow-sm transition-colors duration-200 ease-out placeholder:text-stone-400 focus:border-sage-400 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full text-stone-400 transition-colors duration-200 ease-out hover:bg-stone-100 hover:text-stone-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600"
              >
                <IconX className="h-3 w-3" />
              </button>
            )}
          </div>
          {isLoading && (
            <p role="status" className="sr-only">
              Searching your notes…
            </p>
          )}

          {loadError ? (
            <div className="folia-pop mt-16 text-center" role="alert">
              <p className="font-serif text-xl italic text-stone-400">
                Couldn&rsquo;t load your notes.
              </p>
              <p className="mt-2 text-sm text-stone-500">
                Check your connection, then try again.
              </p>
              <button
                type="button"
                onClick={() => runFetch(folderId, search)}
                className="mt-4 rounded-full border border-stone-300 px-4 py-1.5 text-xs font-medium text-stone-700 transition-colors duration-200 ease-out hover:border-sage-400 hover:text-sage-800 active:scale-[0.98]"
              >
                Try again
              </button>
            </div>
          ) : isLoading && notes.length === 0 ? (
            <NotesSkeleton />
          ) : notes.length === 0 ? (
            <EmptyState
              hasSearch={Boolean(search.trim())}
              hasFolder={Boolean(folderId)}
              onClearSearch={() => setSearch("")}
            />
          ) : (
            <ul
              className={`folia-stagger mt-8 grid grid-cols-1 gap-5 transition-opacity duration-200 ease-out sm:grid-cols-2 lg:grid-cols-3 ${
                isLoading ? "opacity-40" : "opacity-100"
              }`}
            >
              {notes.map((note) => (
                <NoteCard
                  key={note.id}
                  note={note}
                  onDelete={deleteNote ? handleDeleteNote : undefined}
                  deleting={deletingId === note.id}
                  error={failedId === note.id}
                  onDismissError={() => setFailedId(null)}
                />
              ))}
            </ul>
          )}
        </div>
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

function EmptyState({
  hasSearch,
  hasFolder,
  onClearSearch,
}: {
  hasSearch: boolean;
  hasFolder: boolean;
  onClearSearch: () => void;
}) {
  if (hasSearch) {
    return (
      <div className="folia-pop mt-16 text-center">
        <p className="font-serif text-xl italic text-stone-400">
          No notes match that search.
        </p>
        <p className="mt-2 text-sm text-stone-500">
          Try a different word, or check another folder.
        </p>
        <button
          type="button"
          onClick={onClearSearch}
          className="mt-4 rounded-full border border-stone-300 px-4 py-1.5 text-xs font-medium text-stone-700 transition-colors duration-200 ease-out hover:border-sage-400 hover:text-sage-800 active:scale-[0.98]"
        >
          Clear search
        </button>
      </div>
    );
  }

  if (hasFolder) {
    return (
      <div className="folia-pop mt-16 text-center">
        <p className="font-serif text-xl italic text-stone-400">
          Nothing in this folder yet.
        </p>
      </div>
    );
  }

  return (
    <div className="folia-pop mt-16 text-center">
      <p className="font-serif text-2xl italic text-stone-400">
        No notes yet — hit record.
      </p>
      <a
        href="/record"
        className="mt-4 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.08)] transition-all duration-200 ease-out hover:bg-sage-800 active:scale-[0.98]"
      >
        Record your first note
      </a>
    </div>
  );
}
