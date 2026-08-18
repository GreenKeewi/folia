"use client";

import type { FinalizedNote } from "@/lib/finalize/types";
import type { FinalizeStatus } from "./use-recording-session";

interface FinalizedNoteViewProps {
  status: FinalizeStatus;
  note: FinalizedNote | null;
  error: string | null;
  onRetry: () => void;
}

export function FinalizedNoteView({
  status,
  note,
  error,
  onRetry,
}: FinalizedNoteViewProps) {
  if (status === "idle") return null;

  if (status === "running") {
    return (
      <p role="status" className="mt-10 text-sm italic text-stone-400">
        Finishing this note…
      </p>
    );
  }

  if (status === "error") {
    return (
      <div
        role="alert"
        className="mt-10 rounded-2xl border border-red-200 bg-red-50/70 p-5"
      >
        <p className="text-sm text-red-800">
          {error ??
            "We couldn't finish this note. Your transcript is still here — try again."}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-full border border-red-300 px-4 py-1.5 text-xs font-medium text-red-800 transition hover:bg-red-100"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!note) return null;

  return (
    <section aria-labelledby="finalized-heading" className="mt-12">
      <h2
        id="finalized-heading"
        className="text-[11px] font-medium uppercase tracking-[0.14em] text-sage-700"
      >
        Finished note
      </h2>

      {note.title && (
        <p className="mt-3 font-serif text-2xl text-stone-900">{note.title}</p>
      )}

      {note.summary && (
        <p className="mt-3 font-note text-[15px] leading-relaxed text-stone-700">
          {note.summary}
        </p>
      )}

      {note.tags && note.tags.length > 0 && (
        <>
          <h3 id="tags-heading" className="sr-only">
            Topics
          </h3>
          <ul
            aria-labelledby="tags-heading"
            className="mt-4 flex flex-wrap gap-2"
          >
            {note.tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-sage-100 px-3 py-1 text-xs text-sage-800"
              >
                {tag}
              </li>
            ))}
          </ul>
        </>
      )}

      {note.todos.length > 0 && (
        <section aria-labelledby="final-todos-heading" className="mt-8">
          <h3
            id="final-todos-heading"
            className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400"
          >
            To-dos
          </h3>
          <ul className="mt-3 space-y-2">
            {note.todos.map((todo) => (
              <li
                key={todo.text}
                className="font-note text-[15px] leading-snug text-stone-800"
              >
                {todo.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {note.studyGuide && (
        <section aria-labelledby="study-guide-heading" className="mt-8">
          <h3
            id="study-guide-heading"
            className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400"
          >
            Study guide
          </h3>
          {note.studyGuide.sections.map((section) => (
            <div key={section.heading} className="mt-4">
              <h4 className="font-serif text-lg text-stone-900">
                {section.heading}
              </h4>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {section.points.map((point) => (
                  <li
                    key={point}
                    className="font-note text-[15px] leading-snug text-stone-700"
                  >
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {note.flashcards && note.flashcards.length > 0 && (
        <section aria-labelledby="flashcards-heading" className="mt-8">
          <h3
            id="flashcards-heading"
            className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400"
          >
            Flashcards
          </h3>
          <dl className="mt-3 space-y-3">
            {note.flashcards.map((card) => (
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
      )}

      {note.errors.length > 0 && (
        <div
          role="alert"
          className="mt-8 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3"
        >
          <p className="text-sm text-amber-900">
            Some parts of this note couldn&apos;t be generated:{" "}
            {note.errors.map((entry) => LABELS[entry.artifact]).join(", ")}. The
            rest of the note is saved as it is.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 rounded-full border border-amber-300 px-4 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
          >
            Try again
          </button>
        </div>
      )}
    </section>
  );
}

const LABELS: Record<FinalizedNote["errors"][number]["artifact"], string> = {
  title: "the title",
  summary: "the summary",
  tags: "the topics",
  studyGuide: "the study guide",
  flashcards: "the flashcards",
};
