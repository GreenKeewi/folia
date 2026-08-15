"use client";

import { StructuredBlockView } from "./blocks";
import { FinalizedNoteView } from "./finalized-note";
import { RecordButton } from "./record-button";
import {
  useRecordingSession,
  type RecordingSessionOptions,
} from "./use-recording-session";
import { Waveform } from "./waveform";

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
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 pb-40 pt-16">
      <header className="flex items-baseline justify-between">
        <h1 className="font-serif text-3xl text-stone-900">Folia</h1>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="text-xs text-stone-400 transition hover:text-sage-700"
          >
            Sign out
          </button>
        </form>
      </header>

      {error && (
        <p role="alert" className="mt-6 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex-1">
        {!hasContent && status === "idle" && (
          <p className="mt-28 text-center font-serif text-2xl italic text-stone-400">
            Press record and start talking.
          </p>
        )}

        {summary && !finalizedNote && (
          <section
            aria-labelledby="summary-heading"
            className="mt-10 rounded-2xl border border-sage-200/70 bg-sage-50/60 p-5"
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
            <h2
              id="todos-heading"
              className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400"
            >
              To-dos
            </h2>
            <ul className="mt-3 space-y-2">
              {todos.map((todo) => (
                <li
                  key={todo.id}
                  className="flex items-start gap-3 rounded-xl border border-stone-200/70 bg-canvas-raised px-4 py-3"
                >
                  <span
                    aria-hidden
                    className="mt-[6px] h-2 w-2 shrink-0 rounded-full bg-sage-500"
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
                <p className="text-sm text-sage-800">
                  Saved to your notes.
                  {saveWarnings.length > 0 && " Some parts didn't fully save."}
                </p>
                <a
                  href={`/notes/${savedNoteId}`}
                  className="mt-2 inline-block text-sm font-medium text-sage-700 underline underline-offset-2 hover:text-sage-900"
                >
                  Open note
                </a>
              </div>
            )}
            {saveStatus === "error" && (
              <div role="alert" className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
                <p className="text-sm text-red-800">
                  {saveError ?? "We couldn't save this note. Try again."}
                </p>
                <button
                  type="button"
                  onClick={session.retrySave}
                  className="mt-2 rounded-full border border-red-300 px-4 py-1.5 text-xs font-medium text-red-800 transition hover:bg-red-100"
                >
                  Try saving again
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-canvas via-canvas to-transparent pb-10 pt-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-6">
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
