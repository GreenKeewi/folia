"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import {
  requestDeleteNote,
  requestNoteStatus,
  requestRetryProcessing,
  type NoteProcessingStatusResponse,
} from "@/lib/notes/client";
import type { NoteDetail } from "@/lib/notes/types";

const POLL_INTERVAL_MS = 2500;

/**
 * Shown at `/notes/[id]` while an uploaded note's audio is still being
 * transcribed/finalized in the background (`POST /api/notes/upload`'s
 * `after()` job). Polls `GET /api/notes/[id]/status` until the note leaves
 * `processing`, then hands off to the normal note page — mirroring
 * `NoteRecordingView`'s idle-state visual language without sharing its file,
 * since that component is owned by the live-recording flow.
 */
export function NoteUploadView({ note }: { note: NoteDetail }) {
  const router = useRouter();
  const [status, setStatus] = useState<NoteProcessingStatusResponse>({
    status: note.status,
    processingError: note.processingError,
  });
  const [deleting, setDeleting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const statusRef = useRef(status.status);
  useEffect(() => {
    statusRef.current = status.status;
  }, [status.status]);

  useEffect(() => {
    if (status.status !== "processing") return;

    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const next = await requestNoteStatus(note.id);
        if (cancelled) return;
        setStatus(next);
        if (next.status === "active") {
          router.refresh();
        }
      } catch {
        // A single missed poll isn't worth surfacing — the next tick retries.
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [status.status, note.id, router]);

  const handleDelete = async () => {
    setDeleting(true);
    setActionError(null);
    try {
      await requestDeleteNote(note.id);
      router.push("/notes");
    } catch (error) {
      setActionError(
        error instanceof Error && error.message
          ? error.message
          : "We couldn't delete this note. Please try again.",
      );
      setDeleting(false);
    }
  };

  const handleRetry = async () => {
    setRetrying(true);
    setActionError(null);
    try {
      await requestRetryProcessing(note.id);
      setStatus({ status: "processing", processingError: null });
    } catch (error) {
      setActionError(
        error instanceof Error && error.message
          ? error.message
          : "We couldn't retry this note. Please try again.",
      );
      setRetrying(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col px-6 pb-40 pt-10 sm:pt-16">
      <AppHeader />

      {status.status === "failed" ? (
        <div className="folia-rise mt-24 sm:mt-28">
          <div
            role="alert"
            className="mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center"
          >
            <p className="font-serif text-xl text-red-900">This upload didn&apos;t finish.</p>
            <p className="mt-2 text-sm text-red-800">
              {status.processingError ?? "Something went wrong while processing this file."}
            </p>
            {actionError && (
              <p className="mt-2 text-sm text-red-800">{actionError}</p>
            )}
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRetry}
                disabled={retrying || deleting}
                className="rounded-full bg-red-800 px-5 py-2 text-sm font-medium text-white transition-colors duration-200 ease-out hover:bg-red-900 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {retrying ? "Retrying…" : "Try again"}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={retrying || deleting}
                className="rounded-full border border-red-300 px-5 py-2 text-sm font-medium text-red-800 transition-colors duration-200 ease-out hover:bg-red-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting ? "Deleting…" : "Delete note"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="folia-rise mt-24 sm:mt-28" aria-live="polite">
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
            Transcribing your upload…
          </p>
          <p className="mt-3 text-center text-sm text-stone-400/80">
            This note will fill in automatically — feel free to leave this page.
          </p>
        </div>
      )}
    </main>
  );
}
