"use client";

import type { SttNotice } from "./use-recording-session";

/**
 * Honest, non-blocking signal about transcription quality during a live
 * recording. Recoverable failovers (`severity: "info"`) get the same amber
 * language as a warning but a lighter tone — a fatal chain exhaustion
 * (`severity: "warning"`) reuses the amber alert convention from
 * `FinalizedNoteView` so the two moments in a note's life read consistently.
 * Never blocks recording — it renders alongside the dock, not over it.
 */
export function SttStatusBanner({ notice }: { notice: SttNotice | null }) {
  if (!notice) return null;

  const isWarning = notice.severity === "warning";

  return (
    <p
      role={isWarning ? "alert" : "status"}
      data-testid="stt-status-banner"
      className={
        isWarning
          ? "mt-6 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900"
          : "mt-6 rounded-xl border border-sage-200/70 bg-sage-50/60 px-4 py-3 text-sm text-sage-800"
      }
    >
      {notice.message}
    </p>
  );
}
