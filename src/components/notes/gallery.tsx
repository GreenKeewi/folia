"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import type { Folder, NoteSummary } from "@/lib/notes/queries";

export interface NotesGalleryProps {
  initialNotes: NoteSummary[];
  folders: Folder[];
  /** Injectable so tests can swap the search/filter transport. */
  fetchNotes?: (params: {
    folderId: string | null;
    search: string;
  }) => Promise<NoteSummary[]>;
  onCreateFolder?: (name: string) => Promise<Folder>;
}

const SEARCH_DEBOUNCE_MS = 250;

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

export function NotesGallery({
  initialNotes,
  folders,
  fetchNotes = defaultFetchNotes,
  onCreateFolder,
}: NotesGalleryProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [isPending, startTransition] = useTransition();
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderList, setFolderList] = useState(folders);

  const runFetch = useCallback(
    (nextFolderId: string | null, nextSearch: string) => {
      startTransition(() => {
        fetchNotes({ folderId: nextFolderId, search: nextSearch })
          .then(setNotes)
          .catch(() => setNotes([]));
      });
    },
    [fetchNotes],
  );

  useEffect(() => {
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

  return (
    <div className="mx-auto flex w-full max-w-6xl gap-10 px-6 pb-24 pt-12">
      <aside className="w-52 shrink-0" aria-label="Folders">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
          Folders
        </h2>
        <ul className="mt-4 space-y-1">
          <li>
            <button
              type="button"
              onClick={() => setFolderId(null)}
              aria-current={folderId === null}
              className={`w-full rounded-lg px-3 py-1.5 text-left text-sm transition ${
                folderId === null
                  ? "bg-sage-100 text-sage-900"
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
                className={`w-full rounded-lg px-3 py-1.5 text-left text-sm transition ${
                  folderId === folder.id
                    ? "bg-sage-100 text-sage-900"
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
              <form onSubmit={handleCreateFolder} className="space-y-2">
                <label htmlFor="new-folder-name" className="sr-only">
                  Folder name
                </label>
                <input
                  id="new-folder-name"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name"
                  className="w-full rounded-lg border border-stone-200 px-2 py-1 text-sm"
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-sage-600 px-2 py-1 text-xs font-medium text-white"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatingFolder(false)}
                    className="text-xs text-stone-500"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setCreatingFolder(true)}
                className="text-sm text-sage-700 hover:text-sage-900"
              >
                + New folder
              </button>
            )}
          </div>
        )}
      </aside>

      <div className="flex-1">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-serif text-3xl text-stone-900">
            {activeFolderName ?? "Your notes"}
          </h1>
          <a
            href="/record"
            className="rounded-full bg-sage-700 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.08)] transition hover:bg-sage-800"
          >
            + New note
          </a>
        </div>

        <label htmlFor="notes-search" className="sr-only">
          Search notes
        </label>
        <input
          id="notes-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search your notes…"
          className="mt-6 w-full max-w-md rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-800 placeholder:text-stone-400 focus:border-sage-400 focus:outline-none"
        />

        {notes.length === 0 && !isPending ? (
          <EmptyState hasSearch={Boolean(search.trim())} hasFolder={Boolean(folderId)} />
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {notes.map((note) => (
              <li key={note.id}>
                <a
                  href={`/notes/${note.id}`}
                  className="block h-full rounded-2xl border border-stone-200/80 bg-canvas-raised p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition hover:shadow-[0_4px_16px_rgba(28,25,23,0.08)]"
                >
                  <p className="font-serif text-lg text-stone-900">
                    {note.title || "Untitled note"}
                  </p>
                  {note.snippet && (
                    <p className="mt-2 line-clamp-3 font-note text-sm leading-relaxed text-stone-600">
                      {note.snippet}
                    </p>
                  )}
                  <p className="mt-3 text-xs text-stone-400">
                    {formatDate(note.createdAt)}
                  </p>
                  {note.tags.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-1.5">
                      {note.tags.map((tag) => (
                        <li
                          key={tag}
                          className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[11px] text-sage-800"
                        >
                          {tag}
                        </li>
                      ))}
                    </ul>
                  )}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function EmptyState({ hasSearch, hasFolder }: { hasSearch: boolean; hasFolder: boolean }) {
  if (hasSearch) {
    return (
      <div className="mt-16 text-center">
        <p className="font-serif text-xl italic text-stone-400">
          No notes match that search.
        </p>
        <p className="mt-2 text-sm text-stone-500">
          Try a different word, or check another folder.
        </p>
      </div>
    );
  }

  if (hasFolder) {
    return (
      <div className="mt-16 text-center">
        <p className="font-serif text-xl italic text-stone-400">
          Nothing in this folder yet.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-16 text-center">
      <p className="font-serif text-2xl italic text-stone-400">
        No notes yet — hit record.
      </p>
      <a
        href="/record"
        className="mt-4 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.08)] transition hover:bg-sage-800"
      >
        Start your first note
      </a>
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}
