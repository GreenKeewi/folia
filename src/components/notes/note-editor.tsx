"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { NoteBlock, NoteDetail } from "@/lib/notes/types";
import { AudioPlayer } from "./audio-player";

export interface NoteEditorProps {
  note: NoteDetail;
  onUpdateTitle?: (title: string) => Promise<void>;
  onUpdateBlock?: (blockId: string, content: Record<string, unknown>) => Promise<void>;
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

export function NoteEditor({ note, onUpdateTitle, onUpdateBlock }: NoteEditorProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [title, setTitle] = useState(note.title ?? "Untitled note");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(title);
  const [titleError, setTitleError] = useState<string | null>(null);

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
    } catch {
      setTitleError("Couldn't save the title. Try again.");
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl gap-10 px-6 pb-24 pt-12">
      <div className="min-w-0 flex-1">
        <Link href="/notes" className="text-sm text-stone-400 hover:text-sage-700">
          ← Back to your notes
        </Link>

        <div className="mt-4">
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
                className="w-full rounded-lg border border-sage-300 px-2 py-1 font-serif text-3xl text-stone-900 focus:outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(title);
                setEditingTitle(true);
              }}
              className="rounded-lg px-2 py-1 text-left font-serif text-3xl text-stone-900 transition hover:bg-stone-100"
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

        <p className="mt-2 text-xs text-stone-400">
          {formatDate(note.createdAt)}
          {note.durationSeconds ? ` · ${formatDuration(note.durationSeconds)}` : ""}
        </p>

        {note.tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {note.tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-sage-100 px-3 py-1 text-xs text-sage-800"
              >
                {tag}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6">
          <AudioPlayer ref={audioRef} audioUrl={note.audioUrl} />
        </div>

        <div className="mt-10 space-y-8">
          {note.blocks.map((block) => (
            <EditableBlock
              key={block.id}
              block={block}
              onSeek={seekTo}
              onSave={
                onUpdateBlock
                  ? (content) => onUpdateBlock(block.id, content)
                  : undefined
              }
            />
          ))}
        </div>
      </div>

      <aside className="hidden w-64 shrink-0 lg:block" aria-label="Note assistant">
        <div className="rounded-2xl border border-stone-200/70 bg-canvas-raised p-4">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400">
            Assistant
          </h2>
          <p className="mt-2 font-note text-sm leading-relaxed text-stone-500">
            Ask Folia about this note — coming soon.
          </p>
        </div>
      </aside>
    </main>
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
        <div className="mt-2 flex items-start gap-3">
          {block.timestampStart !== null && (
            <button
              type="button"
              onClick={() => onSeek(block.timestampStart)}
              className="mt-1 shrink-0 rounded-full border border-stone-200 px-2 py-0.5 text-[11px] text-stone-500 hover:border-sage-400 hover:text-sage-700"
              aria-label={`Play from ${formatDuration(block.timestampStart)}`}
            >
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
              className="flex items-start gap-3 rounded-xl border border-stone-200/70 bg-canvas-raised px-4 py-3"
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
                className="mt-1 h-4 w-4 shrink-0 accent-sage-600"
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
        <pre className="mt-2 overflow-x-auto rounded-xl border border-stone-200/70 bg-canvas-raised p-4 text-sm text-stone-700">
          {block.content.source}
        </pre>
      </section>
    );
  }

  if (block.type === "diagram") {
    return (
      <section aria-label={LABELS.diagram}>
        {heading}
        <pre className="mt-2 overflow-x-auto rounded-xl border border-stone-200/70 bg-canvas-raised p-4 text-xs text-stone-500">
          {block.content.source}
        </pre>
      </section>
    );
  }

  if (block.type === "chart") {
    return (
      <section aria-label={LABELS.chart}>
        {heading}
        <ul className="mt-2 space-y-1">
          {block.content.points.map((point) => (
            <li key={point.label} className="text-sm text-stone-700">
              {point.label}: {point.value}
            </li>
          ))}
        </ul>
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
            className="rounded-xl border border-stone-200/70 bg-canvas-raised px-4 py-3"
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

  if (!onSave) {
    return <p className={className}>{value}</p>;
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        className={`${className} block w-full rounded-lg px-2 py-1 text-left transition hover:bg-stone-100`}
      >
        {value}
      </button>
    );
  }

  const commit = async () => {
    setEditing(false);
    if (draft !== value) await onSave(draft);
  };

  return (
    <textarea
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      autoFocus
      rows={Math.max(2, Math.ceil(draft.length / 60))}
      className={`${className} w-full resize-y rounded-lg border border-sage-300 px-2 py-1 focus:outline-none`}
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
