"use client";

import Link from "next/link";
import { StructuredBlockView } from "./blocks";
import { FinalizedNoteView } from "./finalized-note";
import { RecordButton, RecordingTimer } from "./record-button";
import {
  useRecordingSession,
  type RecordingSessionOptions,
} from "./use-recording-session";
import { Waveform } from "./waveform";
import { IconArrowRight, IconCheck } from "@/components/icons";

const OVERLINE =
  "text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400";

export function RecordScreen(options: RecordingSessionOptions = {}) {
  const session = useRecordingSession(options);
  const {
    status,
    transcript,
    partial,
    todos,
    blocks,
    summary,
    levels,
    error,
    finalizeStatus,
    finalizedNote,
    finalizeError,
    saveStatus,
    savedNoteId,
    saveError,
    saveWarnings,
  } = session;

  const isRecording = status === "recording";
  const hasContent = Boolean(transcript || partial || blocks.length);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 pb-40 pt-10 sm:pt-16">
      <header className="flex items-center justify-between">
        <Link
          href="/notes"
          className="group inline-flex items-center gap-1.5 rounded-full text-sm font-medium text-stone-500 transition-colors duration-200 ease-out hover:text-sage-800"
        >
          <span
            aria-hidden
            className="h-1.5 w-1.5 rounded-full bg-sage-400 transition-transform duration-200 ease-out group-hover:scale-125"
          />
          Your notes
        </Link>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="rounded-full text-xs font-medium text-stone-400 transition-colors duration-200 ease-out hover:text-sage-700"
          >
            Sign out
          </button>
        </form>
      </header>

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}

      <div className="flex-1">
        {!hasContent && status === "idle" && (
          <div className="mt-24 sm:mt-28">
            <p className="text-center font-serif text-2xl italic text-stone-400">
              Press record and start talking.
            </p>
            <p className="mt-3 text-center text-sm text-stone-400/80">
              Folia writes the note while you speak.
            </p>
          </div>
        )}

        {summary && !finalizedNote && (
          <section
            aria-labelledby="summary-heading"
            className="folia-rise mt-10 rounded-2xl border border-sage-200/70 bg-sage-50/60 p-5"
          >
            <h2
              id="summary-heading"
              className="text-[11px] font-medium uppercase tracking-[0.14em] text-sage-700"
            >
              Summary
            </h2>
            <p className="mt-2 font-note text-[15px] leading-relaxed text-stone-700">
              {summary}
            </p>
          </section>
        )}

        {todos.length > 0 && !finalizedNote && (
          <section aria-labelledby="todos-heading" className="mt-8">
            <h2 id="todos-heading" className={OVERLINE}>
              To-dos
            </h2>
            <ul className="mt-3 space-y-2">
              {todos.map((todo) => (
                <li
                  key={todo.id}
                  className="folia-rise flex items-start gap-3 rounded-xl border border-stone-200/70 bg-canvas-raised px-4 py-3"
                >
                  <span
                    aria-hidden
                    className="mt-[5px] grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border-[1.5px] border-sage-400"
                  />
                  <span className="font-note text-[15px] leading-snug text-stone-800">
                    {todo.text}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(transcript || partial) && (
          <section aria-labelledby="transcript-heading" className="mt-10">
            <h2 id="transcript-heading" className="sr-only">
              Transcript
            </h2>
            <p className="font-note text-lg leading-[1.85] text-stone-800">
              {transcript}
              {partial && (
                <span data-testid="partial-transcript" className="text-stone-400">
                  {transcript ? " " : ""}
                  {partial}
                  <span aria-hidden className="folia-caret" />
                </span>
              )}
            </p>
          </section>
        )}

        {blocks.map((block) => (
          <StructuredBlockView key={block.id} block={block} />
        ))}

        <FinalizedNoteView
          status={finalizeStatus}
          note={finalizedNote}
          error={finalizeError}
          onRetry={session.retryFinalize}
        />

        {finalizeStatus === "done" && (
          <div className="mt-6" aria-live="polite">
            {saveStatus === "saving" && (
              <p role="status" className="text-sm italic text-stone-400">
                Saving to your notes…
              </p>
            )}
            {saveStatus === "done" && savedNoteId && (
              <div className="rounded-2xl border border-sage-200/70 bg-sage-50/60 p-4">
                <p className="flex items-center gap-2 text-sm text-sage-800">
                  <IconCheck className="h-4 w-4 shrink-0 text-sage-600" />
                  Saved to your notes.
                  {saveWarnings.length > 0 && " Some parts didn't fully save."}
                </p>
                <a
                  href={`/notes/${savedNoteId}`}
                  className="group mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-sage-700 underline-offset-4 transition-colors duration-200 ease-out hover:text-sage-900 hover:underline"
                >
                  Open note
                  <IconArrowRight className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:translate-x-0.5" />
                </a>
              </div>
            )}
            {saveStatus === "error" && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50/70 p-4"
              >
                <p className="text-sm text-red-800">
                  {saveError ?? "We couldn't save this note. Try again."}
                </p>
                <button
                  type="button"
                  onClick={session.retrySave}
                  className="mt-2 rounded-full border border-red-300 px-4 py-1.5 text-xs font-medium text-red-800 transition-colors duration-200 ease-out hover:bg-red-100 active:scale-[0.98]"
                >
                  Try saving again
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 bg-gradient-to-t from-canvas via-canvas to-transparent pb-10 pt-8">
        <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col items-center gap-3 px-6">
          {isRecording && <RecordingTimer />}
          <Waveform levels={levels} active={isRecording} />
          <RecordButton
            status={status}
            onStart={session.start}
            onStop={session.stop}
          />
        </div>
      </div>
    </main>
  );
}
