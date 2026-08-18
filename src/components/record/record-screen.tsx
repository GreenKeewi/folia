"use client";

import { useEffect, useRef } from "react";
import { AppHeader } from "@/components/app-header";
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

  /*
   * Keep the newest line on screen while talking: as the transcript grows it
   * pushes content below the fold, and the phrase being spoken right now is
   * the one the speaker wants to see. Follows the tail unless the user wheels
   * or drags away from the bottom to re-read — their scroll position wins
   * over ours, and returning to the bottom resumes following.
   *
   * Intent is read from wheel/touch events rather than scroll events: our own
   * smooth scrolls also fire scroll events, which would trip a naive
   * "not at bottom → stop following" check mid-animation.
   */
  const tailRef = useRef<HTMLDivElement | null>(null);
  const followTail = useRef(true);
  const nearBottom = useRef(true);

  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0) {
        followTail.current = false; // scrolling up to re-read
      } else if (nearBottom.current) {
        followTail.current = true; // wheeled back down to the tail
      }
    };
    let lastTouchY: number | null = null;
    const onTouchStart = (event: TouchEvent) => {
      lastTouchY = event.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY;
      if (lastTouchY !== null && y !== undefined) {
        if (y > lastTouchY) followTail.current = false; // finger down = reading up
        lastTouchY = y;
      }
    };
    const onTouchEnd = () => {
      if (nearBottom.current) followTail.current = true;
    };
    const onScroll = () => {
      nearBottom.current =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 120;
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    const node = tailRef.current;
    if (!node || !followTail.current) return;
    node.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript, partial, blocks.length, todos.length, summary]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 pb-40 pt-10 sm:pt-16">
      <AppHeader />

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
          <div className="folia-rise mt-24 sm:mt-28">
            <div
              aria-hidden
              className="mx-auto flex h-16 items-center justify-center gap-[3px]"
            >
              {Array.from({ length: 24 }, (_, i) => (
                <span
                  key={i}
                  className="w-[3px] rounded-full bg-sage-400/60"
                  style={{
                    // toFixed keeps the string byte-identical server/client:
                    // V8's sin() can differ in the last ULP between Node and
                    // Chrome, and React flags any style string mismatch.
                    height: `${(18 + 70 * Math.abs(Math.sin(i * 0.55))).toFixed(2)}%`,
                    /*
                     * Longhands, not the `animation` shorthand: a var() inside
                     * an inline shorthand fails to serialize at hydration and
                     * React flags the tree as mismatched.
                     */
                    animationName: "folia-breathe",
                    animationDuration: "1.3s",
                    animationTimingFunction: "var(--ease-in-out-strong)",
                    animationDelay: `${i * 60}ms`,
                    animationIterationCount: "infinite",
                  }}
                />
              ))}
            </div>
            <p className="mt-8 text-center font-serif text-2xl italic text-stone-400">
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
                  className="folia-rise flex items-start gap-3 rounded-xl border border-border-default bg-canvas-raised px-4 py-3"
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
            {/* polite live region: the interim phrase is what a screen reader
                user wants spoken back as it settles, without interrupting. */}
            <p
              aria-live="polite"
              className="font-note text-lg leading-[1.85] text-stone-800"
            >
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
          <div key={block.id} className="folia-rise">
            <StructuredBlockView block={block} />
          </div>
        ))}

        <FinalizedNoteView
          status={finalizeStatus}
          note={finalizedNote}
          error={finalizeError}
          onRetry={session.retryFinalize}
        />

        {/* Auto-scroll target: sits after the newest content so the live
            phrase stays in view. */}
        <div ref={tailRef} aria-hidden className="h-px" />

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

      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 bg-gradient-to-t from-canvas via-canvas to-transparent pt-8"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 2.5rem)" }}
      >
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
