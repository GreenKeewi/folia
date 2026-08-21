"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { StructuredBlockView } from "@/components/record/blocks";
import { FinalizedNoteView } from "@/components/record/finalized-note";
import { RecordingDock } from "@/components/record/recording-dock";
import { SttStatusBanner } from "@/components/record/stt-status-banner";
import {
  useRecordingSession,
  type RecordingSessionOptions,
} from "@/components/record/use-recording-session";
import {
  createLiveSummarizeClient,
  requestDeleteNote,
  requestSaveNote as defaultRequestSaveNote,
} from "@/lib/notes/client";
import type { NoteDetail } from "@/lib/notes/types";
import type { SummaryMode } from "@/lib/structure/summary";
import { IconCheck } from "@/components/icons";
import { NoteTabs, type NoteTab } from "./note-tabs";
import { SummaryPanel } from "./summary-panel";

const OVERLINE =
  "text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400";

/** How long the "Saved" confirmation stays up before the view returns to the plain note page. */
const SAVED_REDIRECT_DELAY_MS = 1200;

/**
 * How long to wait before actually deleting an abandoned draft. React's dev
 * Strict Mode intentionally mounts, unmounts, then immediately remounts every
 * component once to surface missing cleanup — an unmount-triggered delete
 * would otherwise nuke the just-created draft note before the "real" mount
 * ever gets to use it. Keying the pending timer by note id (module-scoped, so
 * it survives the remount) lets the second mount cancel it in time.
 */
const ABANDON_DELETE_DELAY_MS = 1500;
const pendingDraftDeletes = new Map<string, ReturnType<typeof setTimeout>>();

export function NoteRecordingView({
  note,
  defaultSummaryMode = "detail",
  sessionOptions,
}: {
  note: NoteDetail;
  defaultSummaryMode?: SummaryMode;
  /** Injectable for tests; production callers should leave this unset. */
  sessionOptions?: RecordingSessionOptions;
}) {
  const router = useRouter();
  const session = useRecordingSession({
    summarize: createLiveSummarizeClient(note.id),
    ...sessionOptions,
    requestSaveNote: (input) =>
      (sessionOptions?.requestSaveNote ?? defaultRequestSaveNote)({
        ...input,
        noteId: note.id,
      }),
  });
  const {
    status,
    transcript,
    partial,
    todos,
    blocks,
    summary,
    levels,
    error,
    sttNotice,
    finalizeStatus,
    finalizedNote,
    finalizeError,
    saveStatus,
    saveError,
    saveWarnings,
    capWarning,
    autoStoppedReason,
  } = session;

  const isRecording = status === "recording";
  const hasContent = Boolean(transcript || partial || blocks.length);

  const [transcriptExpanded, setTranscriptExpanded] = useState(false);
  // Defaults to Transcript while recording; switchable to Summary any time,
  // during or after. Once a save lands, the tab choice is left as-is rather
  // than forced back — the user may have deliberately switched to Summary.
  const [activeTab, setActiveTab] = useState<NoteTab>("transcript");

  const tailRef = useRef<HTMLDivElement | null>(null);
  const followTail = useRef(true);
  const nearBottom = useRef(true);

  const saveStatusRef = useRef(saveStatus);
  useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  // Deletes the still-bare draft note if the user navigates away before a
  // save ever completes. A save in flight is left alone — it may still land.
  // The delete itself is debounced (see ABANDON_DELETE_DELAY_MS) rather than
  // immediate, so a Strict Mode remount can cancel it before it fires.
  useEffect(() => {
    const pending = pendingDraftDeletes.get(note.id);
    if (pending) {
      clearTimeout(pending);
      pendingDraftDeletes.delete(note.id);
    }

    return () => {
      if (saveStatusRef.current === "idle" || saveStatusRef.current === "error") {
        const timer = setTimeout(() => {
          pendingDraftDeletes.delete(note.id);
          void requestDeleteNote(note.id);
        }, ABANDON_DELETE_DELAY_MS);
        pendingDraftDeletes.set(note.id, timer);
      }
    };
  }, [note.id]);

  useEffect(() => {
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY < 0) {
        followTail.current = false;
      } else if (nearBottom.current) {
        followTail.current = true;
      }
    };
    let lastTouchY: number | null = null;
    const onTouchStart = (event: TouchEvent) => {
      lastTouchY = event.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY;
      if (lastTouchY !== null && y !== undefined) {
        if (y > lastTouchY) followTail.current = false;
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

  // Once the note is saved back to itself, hand off to the normal (non-recording)
  // note page so the URL and UI reflect a finished note, not a live session.
  useEffect(() => {
    if (saveStatus !== "done") return;
    const timer = setTimeout(() => {
      router.replace(`/notes/${note.id}`);
    }, SAVED_REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [saveStatus, note.id, router]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col px-6 pb-40 pt-10 sm:pt-16">
      <AppHeader />

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}

      <SttStatusBanner notice={sttNotice} />

      {autoStoppedReason ? (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900"
        >
          {autoStoppedReason}
        </p>
      ) : (
        capWarning &&
        isRecording && (
          <p
            role="status"
            className="mt-6 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900"
          >
            Approaching the 1-hour recording limit — this note will stop
            automatically at 60 minutes. For now, notes are limited to 1 hour.
          </p>
        )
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
                    height: `${(18 + 70 * Math.abs(Math.sin(i * 0.55))).toFixed(2)}%`,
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

        {hasContent && (
          <div className="mt-8">
            <NoteTabs active={activeTab} onChange={setActiveTab} />
          </div>
        )}

        {activeTab === "summary" && hasContent && (
          <SummaryPanel
            noteId={note.id}
            defaultMode={defaultSummaryMode}
            isRecording={isRecording}
            liveSummary={summary}
          />
        )}

        {activeTab === "transcript" && (
          <>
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
                <div className="flex items-center justify-between">
                  <h2 id="transcript-heading" className={OVERLINE}>
                    Transcript
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTranscriptExpanded((expanded) => !expanded)}
                    className="text-[11px] font-medium uppercase tracking-[0.14em] text-stone-400 underline-offset-4 transition-colors duration-200 ease-out hover:text-stone-600 hover:underline"
                  >
                    {transcriptExpanded ? "Hide transcript" : "Show transcript"}
                  </button>
                </div>
                {transcriptExpanded && (
                  <p
                    aria-live="polite"
                    className="mt-3 font-note text-lg leading-[1.85] text-stone-800"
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
                )}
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
          </>
        )}

        <div ref={tailRef} aria-hidden className="h-px" />

        {finalizeStatus === "done" && (
          <div className="mt-6" aria-live="polite">
            {saveStatus === "saving" && (
              <p role="status" className="text-sm italic text-stone-400">
                Saving to your notes…
              </p>
            )}
            {saveStatus === "done" && (
              <div className="rounded-2xl border border-sage-200/70 bg-sage-50/60 p-4">
                <p className="flex items-center gap-2 text-sm text-sage-800">
                  <IconCheck className="h-4 w-4 shrink-0 text-sage-600" />
                  Saved to your notes.
                  {saveWarnings.length > 0 && " Some parts didn't fully save."}
                </p>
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

      <RecordingDock
        status={status}
        levels={levels}
        onStart={session.start}
        onStop={session.stop}
      />
    </main>
  );
}
