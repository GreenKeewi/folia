"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Folder, NoteSummary, SubjectOption } from "@/lib/notes/queries";
import { requestCreateDraftNote } from "@/lib/notes/client";
import { FilterBar, type FilterState } from "./filter-bar";
import { UploadAudioButton } from "./upload-audio-button";
import {
  IconMic,
  IconSearch,
  IconTrash,
  IconUpload,
  IconX,
} from "@/components/icons";

export interface NotesGalleryProps {
  initialNotes: NoteSummary[];
  folders: Folder[];
  subjects: SubjectOption[];
  filters: FilterState;
  /** Injectable so tests can swap the search/filter transport. */
  fetchNotes?: (params: {
    folderId: string | null;
    search: string;
    filters: FilterState;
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
  filters: FilterState;
}): Promise<NoteSummary[]> {
  const query = new URLSearchParams();
  if (params.folderId) query.set("folderId", params.folderId);
  if (params.search) query.set("q", params.search);
  if (params.filters.subjectId) query.set("subject", params.filters.subjectId);
  if (params.filters.durationBucket) query.set("duration", params.filters.durationBucket);
  if (params.filters.recentlyEdited) query.set("edited", "1");
  if (params.filters.unreadOnly) query.set("unread", "1");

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
          className="h-44 rounded-2xl border border-border-default bg-canvas-raised p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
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
        className="group flex h-full flex-col rounded-2xl border border-border-default bg-canvas-raised p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-sage-200 hover:shadow-[0_2px_4px_rgba(28,25,23,0.04),0_12px_28px_-12px_rgba(63,83,59,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600 active:scale-[0.99]"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-2 min-w-0 break-words font-serif text-lg leading-snug text-stone-900">
            {note.title || "Untitled note"}
          </p>
          <NoteWaveform seed={note.id} />
        </div>
        {note.snippet && (
          <p className="mt-2 line-clamp-3 flex-1 font-note text-sm leading-relaxed text-stone-600">
            {note.snippet}
          </p>
        )}
        <p className="tnum mt-4 text-xs text-stone-400">
          {formatDate(note.createdAt)}
        </p>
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
  subjects,
  filters: initialFilters,
  fetchNotes = defaultFetchNotes,
  onCreateFolder,
  deleteNote,
}: NotesGalleryProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [folderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [folderList] = useState(folders);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [clearingText, setClearingText] = useState("");
  const [creatingNote, setCreatingNote] = useState(false);
  const router = useRouter();

  const handleNewNote = useCallback(async () => {
    if (creatingNote) return;
    setCreatingNote(true);
    try {
      const { noteId } = await requestCreateDraftNote();
      router.push(`/notes/${noteId}?record=1`);
    } catch {
      setCreatingNote(false);
    }
  }, [creatingNote, router]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const placeholderRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  // The server already delivered the first page; don't refetch (and flash
  // a loading state) on mount. Only search/folder changes trigger fetches.
  const skipInitialFetch = useRef(true);

  const runFetch = useCallback(
    (nextFolderId: string | null, nextSearch: string, nextFilters: FilterState) => {
      setIsLoading(true);
      fetchNotes({ folderId: nextFolderId, search: nextSearch, filters: nextFilters })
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
      runFetch(folderId, search, filters);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, folderId, filters]);

  const hasActiveFilters =
    filters.subjectId !== null ||
    filters.durationBucket !== null ||
    filters.recentlyEdited ||
    filters.unreadOnly;

  const activeFolderName = useMemo(
    () => folderList.find((f) => f.id === folderId)?.name ?? null,
    [folderList, folderId],
  );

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

  // Fly-out + per-word streak dissolve on clear, per transitions-dev's
  // "input clear with dissolve". Per-frame JS is required: the streak's
  // rise/peak/fall envelope can't be expressed as a static @keyframe.
  const handleClearSearch = useCallback(() => {
    const input = searchInputRef.current;
    const mirror = mirrorRef.current;
    const placeholder = placeholderRef.current;
    const glow = glowRef.current;
    if (!input || !mirror || !placeholder || !glow || isClearing || !search) return;

    const text = search;
    const keepFocus = document.activeElement === input;
    const root = document.documentElement;
    const rootStyle = getComputedStyle(root);
    const num = (name: string, fallback: number) => {
      const v = parseFloat(rootStyle.getPropertyValue(name));
      return Number.isFinite(v) ? v : fallback;
    };

    const total = num("--clear-dur", 1000);
    const outDur = num("--clear-out-dur", 400);
    const inDur = num("--clear-in-dur", 400);
    const outFly = num("--clear-out-fly", 12);
    const inFly = num("--clear-in-fly", 12);
    const blur = num("--clear-blur", 2);
    const delay = num("--glow-delay", 50);
    const peakAt = num("--glow-peak-at", 0.15);
    const gOp = num("--glow-opacity", 0.42);
    const easeOut = bezier(rootStyle.getPropertyValue("--clear-out-ease"));
    const easeIn = bezier(rootStyle.getPropertyValue("--clear-in-ease"));

    // Build the per-word radial-gradient streak stack up front, before the
    // value clears, so it aligns with where each word sat in the field.
    const canvas = document.createElement("canvas").getContext("2d");
    let glowBackground = "";
    if (canvas) {
      canvas.font = getComputedStyle(input).font;
      const isDark = root.getAttribute("data-theme") === "dark";
      const rgb = isDark ? "255,255,255" : "0,0,0";
      const w = input.parentElement?.clientWidth || 280;
      const padLeft = parseFloat(getComputedStyle(input).paddingLeft) || 12;
      const spread = num("--glow-spread", 1.5);
      const layers: string[] = [];
      let x = 0;
      text.split(/(\s+)/).forEach((seg) => {
        const segW = canvas.measureText(seg).width;
        if (seg.trim()) {
          const cx = padLeft + x + segW / 2;
          const hw = Math.max(segW * 0.45, 8) * spread;
          (
            [
              [0, 0.8, 7, 0.22],
              [hw * 0.45, 0.55, 8, 0.18],
              [-hw * 0.4, 0.65, 6, 0.16],
              [hw * 0.15, 0.9, 5, 0.14],
            ] as const
          ).forEach(([dx, rwm, rh, a]) => {
            const lx = (((cx + dx) / w) * 100).toFixed(2);
            layers.push(
              `radial-gradient(ellipse ${Math.max(hw * rwm, 2).toFixed(1)}px ${rh}px at ${lx}% 100%, rgba(${rgb},${a}), transparent)`,
            );
          });
        }
        x += segW;
      });
      glowBackground = layers.join(", ");
    }

    setClearingText(text);
    setIsClearing(true);
    setSearch("");
    glow.style.background = glowBackground;
    glow.style.opacity = "0";
    placeholder.style.transform = `translateY(-${inFly}px)`;
    placeholder.style.opacity = "0.9";
    placeholder.style.filter = `blur(${blur}px)`;

    const t0 = performance.now();
    const tick = (now: number) => {
      const el = now - t0;
      const eo = easeOut(Math.min(1, el / outDur));
      mirror.style.transform = `translateY(${(eo * outFly).toFixed(1)}px)`;
      mirror.style.opacity = (1 - eo).toFixed(3);
      mirror.style.filter = `blur(${(eo * blur).toFixed(1)}px)`;

      const ei = easeIn(Math.min(1, el / inDur));
      placeholder.style.transform = `translateY(${(-inFly + ei * inFly).toFixed(1)}px)`;
      placeholder.style.opacity = (0.9 + ei * 0.1).toFixed(3);
      placeholder.style.filter = `blur(${(blur - ei * blur).toFixed(1)}px)`;

      let g = 0;
      if (el > delay) {
        const gp = Math.min(1, (el - delay) / Math.max(1, total - delay));
        g = gp < peakAt ? gp / peakAt : 1 - (gp - peakAt) / (1 - peakAt);
      }
      glow.style.opacity = (g * gOp).toFixed(3);

      if (el < total) {
        requestAnimationFrame(tick);
      } else {
        setIsClearing(false);
        setClearingText("");
        [mirror, placeholder].forEach((node) => (node.style.cssText = ""));
        glow.style.opacity = "0";
        glow.style.background = "";
        if (keepFocus) requestAnimationFrame(() => input.focus({ preventScroll: true }));
      }
    };
    requestAnimationFrame(tick);
  }, [search, isClearing]);

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-24 pt-6 sm:pt-10">
      <div className="mt-8">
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
            <div className="flex items-center gap-2">
              <UploadAudioButton>
                {({ uploading, onClick }) => (
                  <button
                    type="button"
                    onClick={onClick}
                    disabled={uploading}
                    className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-2.5 text-sm font-medium text-stone-600 transition-colors duration-200 ease-out hover:border-sage-300 hover:bg-sage-50 hover:text-sage-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <IconUpload className="h-3.5 w-3.5" />
                    {uploading ? "Uploading…" : "Upload audio"}
                  </button>
                )}
              </UploadAudioButton>
              <button
                type="button"
                onClick={handleNewNote}
                disabled={creatingNote}
                className="group inline-flex items-center gap-2 rounded-full bg-sage-700 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.1),0_6px_16px_-8px_rgba(63,83,59,0.5)] transition-all duration-200 ease-out hover:bg-sage-800 hover:shadow-[0_1px_2px_rgba(28,25,23,0.1),0_8px_20px_-8px_rgba(63,83,59,0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-700 active:scale-[0.98] disabled:opacity-60"
              >
                <IconMic className="h-3.5 w-3.5" />
                New note
              </button>
            </div>
          </div>

          <div
            className={`t-clear relative mt-6 max-w-md ${search || isClearing ? "has-value" : ""} ${isClearing ? "is-clearing" : ""}`}
          >
            <label htmlFor="notes-search" className="sr-only">
              Search notes
            </label>
            {isLoading ? (
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-4 z-10 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-stone-200 border-t-sage-600"
              />
            ) : (
              <IconSearch className="pointer-events-none absolute top-1/2 left-4 z-10 h-4 w-4 -translate-y-1/2 text-stone-400" />
            )}
            <input
              ref={searchInputRef}
              id="notes-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your notes…"
              className="w-full rounded-full border border-border-default bg-white py-2 pr-10 pl-10 text-sm text-stone-800 shadow-sm transition-colors duration-200 ease-out placeholder:text-stone-400 focus:border-sage-400 focus:outline-none"
            />
            <div
              ref={mirrorRef}
              aria-hidden
              className="t-clear-mirror pr-10 pl-10 text-sm text-stone-800"
            >
              {isClearing ? clearingText : search}
            </div>
            <div
              ref={placeholderRef}
              aria-hidden
              className="t-clear-placeholder pr-10 pl-10 text-sm text-stone-400"
            >
              Search your notes…
            </div>
            <div ref={glowRef} aria-hidden className="t-clear-glow rounded-full" />
            {(search || isClearing) && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="t-clear-btn absolute top-1/2 right-3 z-10 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full text-stone-400 transition-colors duration-200 ease-out hover:bg-stone-100 hover:text-stone-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600"
              >
                <IconX className="h-3 w-3" />
              </button>
            )}
          </div>

          <FilterBar
            subjects={subjects}
            filters={filters}
            onFiltersChange={setFilters}
          />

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
                onClick={() => runFetch(folderId, search, filters)}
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
              hasFilters={hasActiveFilters}
              onClearSearch={() => setSearch("")}
              onNewNote={handleNewNote}
              creatingNote={creatingNote}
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

/** Minimal cubic-bezier(x1,y1,x2,y2) sampler so JS easing matches CSS. */
function bezier(str: string): (t: number) => number {
  const m = str.match(/cubic-bezier\(([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+)\)/);
  if (!m) return (t) => t;
  const [x1, y1, x2, y2] = m.slice(1).map(Number);
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const dx = ((ax * s + bx) * s + cx) * s - t;
      const d = (3 * ax * s + 2 * bx) * s + cx;
      if (Math.abs(dx) < 1e-6 || d === 0) break;
      s -= dx / d;
    }
    return ((ay * s + by) * s + cy) * s;
  };
}

function EmptyState({
  hasSearch,
  hasFolder,
  hasFilters,
  onClearSearch,
  onNewNote,
  creatingNote,
}: {
  hasSearch: boolean;
  hasFolder: boolean;
  hasFilters: boolean;
  onClearSearch: () => void;
  onNewNote: () => void;
  creatingNote: boolean;
}) {
  const staggerRef = useRef<HTMLDivElement>(null);

  // Replay the staggered reveal whenever the branch (and thus the message)
  // changes — remove, reflow, re-add is what guarantees the transition
  // replays instead of no-op'ing because the class was already present.
  useEffect(() => {
    const el = staggerRef.current;
    if (!el) return;
    el.classList.remove("is-shown");
    void el.offsetHeight;
    el.classList.add("is-shown");
  }, [hasSearch, hasFilters, hasFolder]);

  if (hasSearch) {
    return (
      <div ref={staggerRef} className="t-stagger mt-16 text-center">
        <p className="t-stagger-line t-stagger-line--1 font-serif text-xl italic text-stone-400">
          No notes match that search.
        </p>
        <p className="t-stagger-line t-stagger-line--2 mt-2 text-sm text-stone-500">
          Try a different word, or clear your filters.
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

  if (hasFilters) {
    return (
      <div ref={staggerRef} className="t-stagger mt-16 text-center">
        <p className="t-stagger-line t-stagger-line--1 font-serif text-xl italic text-stone-400">
          No notes match the selected filters.
        </p>
      </div>
    );
  }

  if (hasFolder) {
    return (
      <div ref={staggerRef} className="t-stagger mt-16 text-center">
        <p className="t-stagger-line t-stagger-line--1 font-serif text-xl italic text-stone-400">
          Nothing in this folder yet.
        </p>
      </div>
    );
  }

  return (
    <div ref={staggerRef} className="t-stagger mt-16 text-center">
      <p className="t-stagger-line t-stagger-line--1 font-serif text-2xl italic text-stone-400">
        No notes yet — hit record.
      </p>
      <button
        type="button"
        onClick={onNewNote}
        disabled={creatingNote}
        className="mt-4 inline-block rounded-full bg-sage-700 px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(28,25,23,0.08)] transition-all duration-200 ease-out hover:bg-sage-800 active:scale-[0.98] disabled:opacity-60"
      >
        Record your first note
      </button>
    </div>
  );
}
