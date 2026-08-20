"use client";

import { useEffect, useState } from "react";
import type { RecordingStatus } from "./use-recording-session";

interface RecordButtonProps {
  status: RecordingStatus;
  onStart: () => void;
  onStop: () => void;
  size?: "default" | "compact";
}

const LABELS: Record<RecordingStatus, string> = {
  idle: "Start recording",
  starting: "Starting…",
  recording: "Stop recording",
  stopping: "Stopping…",
};

export function RecordButton({
  status,
  onStart,
  onStop,
  size = "default",
}: RecordButtonProps) {
  const isRecording = status === "recording";
  const isBusy = status === "starting" || status === "stopping";
  const compact = size === "compact";

  return (
    <button
      type="button"
      aria-label={LABELS[status]}
      aria-pressed={isRecording}
      disabled={isBusy}
      onClick={isRecording ? onStop : onStart}
      className={`group relative grid place-items-center rounded-full bg-gradient-to-b from-sage-400 to-sage-600 shadow-[0_10px_30px_-8px_rgba(62,83,59,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] transition duration-200 ease-out hover:shadow-[0_14px_36px_-8px_rgba(62,83,59,0.6),inset_0_1px_0_rgba(255,255,255,0.55)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage-600 active:scale-[0.97] disabled:opacity-70 ${
        compact ? "h-10 w-10" : "h-14 w-14"
      }`}
    >
      {isRecording && (
        <>
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-sage-400/30"
            style={{ animation: "folia-pulse-ring 2s var(--ease-out-expo) infinite" }}
          />
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-sage-400/20"
            style={{
              animation:
                "folia-pulse-ring 2s var(--ease-out-expo) 0.66s infinite",
            }}
          />
        </>
      )}
      <span
        aria-hidden
        className={
          isRecording
            ? compact
              ? "h-3 w-3 rounded-[3px] bg-white shadow-sm"
              : "h-4 w-4 rounded-md bg-white shadow-sm"
            : compact
              ? "h-3.5 w-3.5 rounded-full bg-white/95 shadow-sm transition-transform duration-200 ease-out group-hover:scale-105"
              : "h-5 w-5 rounded-full bg-white/95 shadow-sm transition-transform duration-200 ease-out group-hover:scale-105"
        }
      />
      {isBusy && (
        <span
          aria-hidden
          className={`absolute animate-spin rounded-full border-2 border-white/40 border-t-white ${
            compact ? "h-[18px] w-[18px]" : "h-6 w-6"
          }`}
        />
      )}
    </button>
  );
}

/**
 * Elapsed recording time, tabular so the digits don't jump. Mounts only
 * while recording (conditional in the parent), so each recording starts
 * from zero with no reset logic.
 */
export function RecordingTimer() {
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const handle = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(handle);
  }, []);

  const elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
  const minutes = Math.floor(elapsed / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (elapsed % 60).toString().padStart(2, "0");

  return (
    <p
      aria-hidden
      className="tnum text-sm font-medium tracking-wide text-sage-700"
    >
      {minutes}:{seconds}
    </p>
  );
}
