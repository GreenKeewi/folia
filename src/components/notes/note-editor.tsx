"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { NoteBlock, NoteDetail } from "@/lib/notes/types";
import type { SummaryMode } from "@/lib/structure/summary";
import { AudioPlayer } from "./audio-player";
import { NoteTabs, type NoteTab } from "./note-tabs";
import { SummaryPanel } from "./summary-panel";
import {
  ChartRender,
  LatexRender,
  MermaidRender,
  renderKatex,
} from "@/components/record/blocks";
import { AppHeader } from "@/components/app-header";
import { IconArchive, IconArrowLeft, IconPlay, IconTrash, IconX } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { CheckCircle2 } from "lucide-react";

export interface NoteEditorProps {
  note: NoteDetail;
  defaultSummaryMode?: SummaryMode;
  /** "summary" on a repeat view, "transcript" on a first view (see NoteEditorPage). */
  defaultTab?: NoteTab;
  onUpdateTitle?: (title: string) => Promise<void>;
  onUpdateBlock?: (blockId: string, content: Record<string, unknown>) => Promise<void>;
  /** Deletes the note server-side; resolves once the note is gone. */
  onDeleteNote?: (noteId: string) => Promise<void>;
  /** Archives the note server-side; resolves once the note is archived. */
  onArchiveNote?: (noteId: string) => Promise<void>;
}

const LABELS: Record<NoteBlock["type"], string> = {
  transcript: "Transcript",
  summary: "Summary",
  todo: "To-dos",
  formula: "Math",
  diagram: "Diagram",
  chart: "Chart",
  flashcard: "Flashcards",
};

/** How long the armed "Delete?" state stays clickable before disarming. */
const DELETE_ARM_TIMEOUT_MS = 4000;

export function NoteEditor({
  note,
  defaultSummaryMode = "detail",
  defaultTab = "transcript",
  onUpdateTitle,
  onUpdateBlock,
  onDeleteNote,
  onArchiveNote,
}: NoteEditorProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<NoteTab>(defaultTab);
  const [title, setTitle] = useState(note.title ?? "Untitled note");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState(false);
  const { message: savedToast, token: savedToastToken, show: showSavedToast } = useSaveToast();

  useEffect(() => {
    if (!deleteArmed) return;
    const handle = setTimeout(() => setDeleteArmed(false), DELETE_ARM_TIMEOUT_MS);
    return () => clearTimeout(handle);
  }, [deleteArmed]);

  // Deleting from the detail page is final in the sense that matters to the
  // user: the page they are reading ceases to exist. No optimistic removal
  // here — wait for the server, then route back only once it's really gone.
  const confirmDelete = async () => {
    if (!onDeleteNote) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await onDeleteNote(note.id);
      router.push("/notes");
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  };

  // Archiving is reversible (unlike delete), so no confirm step: one click
  // archives and returns to the gallery, where the note simply disappears
  // from the active list.
  const confirmArchive = async () => {
    if (!onArchiveNote) return;
    setArchiving(true);
    setArchiveError(false);
    try {
      await onArchiveNote(note.id);
      router.push("/notes");
    } catch {
      setArchiveError(true);
    } finally {
      setArchiving(false);
    }
  };

  const seekTo = (seconds: number | null) => {
    if (seconds === null || !audioRef.current) return;
    audioRef.current.currentTime = seconds;
    void audioRef.current.play().catch(() => {});
  };

  const saveTitle = async () => {
    const next = titleDraft.trim();
    if (!next) {
      setTitleError("Give this note a title.");
      return;
    }
    setTitleError(null);
    setTitle(next);
    setEditingTitle(false);
    try {
      await onUpdateTitle?.(next);
      showSavedToast();
    } catch {
      setTitleError("Couldn't save the title. Try again.");
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-6 pb-24 pt-6 sm:pt-10">
      <AppHeader />

      <div className="mt-8">
        <div className="min-w-0">
          <Link
            href="/notes"
            className="group inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-stone-500 transition-colors duration-200 ease-out hover:text-sage-800"
          >
            <IconArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:-translate-x-0.5" />
            Back to your notes
          </Link>

        <div className="mt-6">
          {editingTitle ? (
            <div>
              <label htmlFor="note-title" className="sr-only">
                Note title
              </label>
              <input
                id="note-title"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={saveTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveTitle();
                  if (e.key === "Escape") {
                    setTitleDraft(title);
                    setEditingTitle(false);
                  }
                }}
                autoFocus
                className="w-full rounded-lg border border-sage-300 bg-canvas-raised px-3 py-1.5 font-serif text-3xl tracking-[-0.01em] text-stone-900 shadow-sm focus:border-sage-500 focus:outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(title);
                setEditingTitle(true);
              }}
              className="-ml-2 rounded-lg px-2 py-1 text-left font-serif text-3xl tracking-[-0.01em] text-stone-900 transition-colors duration-150 ease-out hover:bg-sage-50"
              aria-label="Edit title"
            >
              {title}
            </button>
          )}
          {titleError && (
            <p role="alert" className="mt-1 text-sm text-red-700">
              {titleError}
            </p>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="tnum text-xs text-stone-400">
            {formatDate(note.createdAt)}
            {note.durationSeconds ? ` · ${formatDuration(note.durationSeconds)}` : ""}
          </p>
          {onArchiveNote && (
            <button
              type="button"
              onClick={confirmArchive}
              disabled={archiving}
              className="inline-flex items-center gap-1 rounded-full text-xs text-stone-400 transition-colors duration-200 ease-out hover:bg-sage-50 hover:text-sage-700 disabled:opacity-60"
            >
              <IconArchive className="h-3.5 w-3.5" />
              {archiving ? "Archiving…" : "Archive"}
            </button>
          )}
          {archiveError && (
            <p role="alert" className="text-xs text-red-700">
              Couldn&rsquo;t archive this note. Try again.
            </p>
          )}
          {onDeleteNote && (
            <NoteDeleteControl
              title={note.title}
              armed={deleteArmed}
              deleting={deleting}
              error={deleteError}
              onArm={() => setDeleteArmed(true)}
              onCancel={() => setDeleteArmed(false)}
              onConfirm={confirmDelete}
            />
          )}
        </div>

        <div className="mt-6">
          <AudioPlayer ref={audioRef} audioUrl={note.audioUrl} />
        </div>

        <div className="mt-8">
          <NoteTabs active={activeTab} onChange={setActiveTab} />

          {activeTab === "transcript" && (
            <div
              id="transcript-panel"
              role="tabpanel"
              aria-labelledby="transcript-tab"
              className="mt-6 space-y-8"
            >
              {note.blocks
                .filter((block) => block.type !== "summary")
                .map((block) => (
                  <EditableBlock
                    key={block.id}
                    block={block}
                    onSeek={seekTo}
                    onSave={
                      onUpdateBlock
                        ? async (content) => {
                            await onUpdateBlock(block.id, content);
                            showSavedToast();
                          }
                        : undefined
                    }
                  />
                ))}
            </div>
          )}

          {activeTab === "summary" && (
            <SummaryPanel
              noteId={note.id}
              defaultMode={defaultSummaryMode}
              isRecording={false}
              liveSummary=""
            />
          )}
        </div>
        </div>
      </div>

      <SaveToast message={savedToast} token={savedToastToken} />
    </main>
  );
}

/** How long the "Saved" toast stays visible before fading out. */
const SAVE_TOAST_TIMEOUT_MS = 2200;

/**
 * Bumping `key` re-triggers the toast even if the message text is
 * identical to the last one shown (e.g. two quick edits in a row).
 */
function useSaveToast() {
  const [state, setState] = useState<{ message: string; key: number } | null>(null);

  useEffect(() => {
    if (!state) return;
    const handle = setTimeout(() => setState(null), SAVE_TOAST_TIMEOUT_MS);
    return () => clearTimeout(handle);
  }, [state]);

  return {
    message: state?.message ?? null,
    token: state?.key ?? 0,
    show: (message = "Saved") =>
      setState((prev) => ({ message, key: (prev?.key ?? 0) + 1 })),
  };
}

function SaveToast({ message, token }: { message: string | null; token: number }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-6 right-6 z-50 w-full max-w-xs"
    >
      {message && (
        <Alert
          key={token}
          className="animate-save-toast pointer-events-auto shadow-lg"
        >
          <CheckCircle2 className="text-sage-600" />
          <AlertDescription className="text-stone-800">{message}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/**
 * Two-step delete on the detail page, mirroring the gallery's arm → confirm
 * pattern. The resting state is a quiet trash icon; the first click arms a
 * confirm (auto-disarms after a beat), the second click deletes. A failed
 * delete says so instead of routing the user off a page that still exists.
 */
function NoteDeleteControl({
  title,
  armed,
  deleting,
  error,
  onArm,
  onCancel,
  onConfirm,
}: {
  title: string | null;
  armed: boolean;
  deleting: boolean;
  error: boolean;
  onArm: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (error) {
    return (
      <p role="alert" className="text-xs text-red-700">
        Couldn&rsquo;t delete this note — it&rsquo;s still here. Try again.
      </p>
    );
  }

  if (armed) {
    return (
      <span className="flex items-center gap-1">
        <button
          type="button"
          onClick={onConfirm}
          disabled={deleting}
          className="rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm transition-all duration-200 ease-out hover:bg-red-700 active:scale-[0.97] disabled:opacity-60"
        >
          {deleting ? "Deleting…" : "Confirm"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel delete"
          className="grid h-6 w-6 place-items-center rounded-full text-stone-400 transition-colors duration-200 ease-out hover:bg-stone-100 hover:text-stone-600"
        >
          <IconX className="h-3 w-3" />
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onArm}
      aria-label={`Delete note ${title || "Untitled note"}`}
      className="inline-flex items-center gap-1 rounded-full text-xs text-stone-400 transition-colors duration-200 ease-out hover:bg-red-50 hover:text-red-600"
    >
      <IconTrash className="h-3.5 w-3.5" />
      Delete
    </button>
  );
}

function EditableBlock({
  block,
  onSave,
  onSeek,
}: {
  block: NoteBlock;
  onSave?: (content: Record<string, unknown>) => Promise<void>;
  onSeek: (seconds: number | null) => void;
}) {
  const heading = (
    <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
      {LABELS[block.type]}
    </h2>
  );

  if (block.type === "transcript") {
    return (
      <section aria-label={LABELS.transcript}>
        {heading}
        {block.content.status === "lost" && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3"
          >
            <p className="text-sm text-amber-900">
              {block.content.note ??
                "We lost part of this recording — here's what we have."}
            </p>
          </div>
        )}
        <div className="mt-2 flex items-start gap-3">
          {block.timestampStart !== null && (
            <button
              type="button"
              onClick={() => onSeek(block.timestampStart)}
              className="tnum group/timestamp mt-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-border-default px-2.5 py-0.5 text-[11px] text-stone-500 transition-colors duration-150 ease-out hover:border-sage-400 hover:text-sage-700"
              aria-label={`Play from ${formatDuration(block.timestampStart)}`}
            >
              <IconPlay className="h-2.5 w-2.5 opacity-70 transition-opacity duration-150 group-hover/timestamp:opacity-100" />
              {formatDuration(block.timestampStart)}
            </button>
          )}
          <EditableText
            value={block.content.text}
            onSave={onSave ? (text) => onSave({ text }) : undefined}
            className="font-note text-lg leading-[1.85] text-stone-800"
          />
        </div>
      </section>
    );
  }

  if (block.type === "summary") {
    if (block.content.sections) {
      return (
        <section aria-label="Study guide">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
            {block.content.heading ?? "Study guide"}
          </h2>
          {block.content.sections.map((section) => (
            <div key={section.heading} className="mt-4">
              <h3 className="font-serif text-lg text-stone-900">{section.heading}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {section.points.map((point) => (
                  <li key={point} className="font-note text-[15px] text-stone-700">
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      );
    }

    return (
      <section aria-label={LABELS.summary}>
        {heading}
        <EditableText
          value={block.content.text ?? ""}
          onSave={onSave ? (text) => onSave({ text }) : undefined}
          className="mt-2 font-note text-[15px] leading-relaxed text-stone-700"
        />
      </section>
    );
  }

  if (block.type === "todo") {
    return (
      <section aria-label={LABELS.todo}>
        {heading}
        <ul className="mt-3 space-y-2">
          {block.content.items.map((todo, index) => (
            <li
              key={`${todo.text}-${index}`}
              className="flex items-start gap-3 rounded-xl border border-border-default bg-canvas-raised px-4 py-3"
            >
              <input
                type="checkbox"
                checked={todo.done}
                aria-label={todo.text}
                onChange={async (e) => {
                  const items = block.content.items.map((item, i) =>
                    i === index ? { ...item, done: e.target.checked } : item,
                  );
                  await onSave?.({ items });
                }}
                className="mt-[3px] h-4 w-4 shrink-0 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-stone-300 bg-canvas-raised transition-colors duration-150 ease-out checked:border-sage-600 checked:bg-sage-600 hover:border-sage-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage-600"
                style={{
                  backgroundImage:
                    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m3 8.5 3.4 3.4L13 4.7'/%3E%3C/svg%3E\")",
                  backgroundSize: "10px 10px",
                  backgroundPosition: "center",
                  backgroundRepeat: "no-repeat",
                }}
              />
              <span
                className={`font-note text-[15px] leading-snug ${
                  todo.done ? "text-stone-400 line-through" : "text-stone-800"
                }`}
              >
                {todo.text}
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (block.type === "formula") {
    return (
      <section aria-label={LABELS.formula}>
        {heading}
        <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
          <LatexRender html={renderKatex(block.content.source)} source={block.content.source} />
        </div>
      </section>
    );
  }

  if (block.type === "diagram") {
    return (
      <section aria-label={LABELS.diagram}>
        {heading}
        <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
          <MermaidRender source={block.content.source} />
        </div>
      </section>
    );
  }

  if (block.type === "chart") {
    return (
      <section aria-label={LABELS.chart}>
        {heading}
        <div className="mt-2 rounded-xl border border-border-default bg-canvas-raised p-4">
          <ChartRender points={block.content.points} />
        </div>
      </section>
    );
  }

  return (
    <section aria-label={LABELS.flashcard}>
      {heading}
      <dl className="mt-3 space-y-3">
        {block.content.cards.map((card) => (
          <div
            key={card.front}
            className="rounded-xl border border-border-default bg-canvas-raised px-4 py-3"
          >
            <dt className="font-note text-[15px] font-medium text-stone-900">
              {card.front}
            </dt>
            <dd className="mt-1 font-note text-[15px] leading-snug text-stone-700">
              {card.back}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function EditableText({
  value,
  onSave,
  className,
}: {
  value: string;
  onSave?: (text: string) => Promise<void>;
  className: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  // Tracks the last value we know is saved (or the server-given value), so
  // the display doesn't snap back to the stale `value` prop after a commit —
  // the parent's note data isn't re-fetched after every block save.
  const [savedValue, setSavedValue] = useState(value);
  const [error, setError] = useState<string | null>(null);

  if (!onSave) {
    return <p className={className}>{value}</p>;
  }

  if (!editing) {
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            setDraft(savedValue);
            setError(null);
            setEditing(true);
          }}
          className={`${className} block w-full rounded-lg px-2 py-1 text-left transition-colors duration-150 ease-out hover:bg-sage-50`}
        >
          {savedValue}
        </button>
        {error && (
          <p role="alert" className="mt-1 px-2 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    );
  }

  const commit = () => {
    const next = draft;
    const previous = savedValue;
    setEditing(false);
    if (next === previous) return;
    // Optimistic: show the new text and fire the save toast immediately;
    // only roll back if the request actually fails.
    setSavedValue(next);
    setError(null);
    onSave(next).catch(() => {
      setSavedValue(previous);
      setError("Couldn't save that change. Try again.");
    });
  };

  return (
    <textarea
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      autoFocus
      rows={Math.max(2, Math.ceil(draft.length / 60))}
      className={`${className} w-full resize-y rounded-lg border border-sage-300 bg-canvas-raised px-3 py-2 shadow-sm focus:border-sage-500 focus:outline-none`}
    />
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

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
