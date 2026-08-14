"use client";

import type { RecordingStatus } from "./use-recording-session";

interface RecordButtonProps {
  status: RecordingStatus;
  onStart: () => void;
  onStop: () => void;
}

const LABELS: Record<RecordingStatus, string> = {
  idle: "Start recording",
  starting: "Starting…",
  recording: "Stop recording",
  stopping: "Stopping…",
};

export function RecordButton({ status, onStart, onStop }: RecordButtonProps) {
  const isRecording = status === "recording";
  const isBusy = status === "starting" || status === "stopping";

  return (
    <button
      type="button"
      aria-label={LABELS[status]}
      aria-pressed={isRecording}
      disabled={isBusy}
      onClick={isRecording ? onStop : onStart}
      className={[
        "group relative grid h-24 w-24 place-items-center rounded-full",
        "bg-gradient-to-b from-sage-400 to-sage-600",
        "shadow-[0_10px_30px_-8px_rgba(62,83,59,0.55),inset_0_1px_0_rgba(255,255,255,0.45)]",
        "transition duration-200 ease-out",
        "hover:shadow-[0_14px_36px_-8px_rgba(62,83,59,0.6),inset_0_1px_0_rgba(255,255,255,0.55)]",
        "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage-600",
        "active:translate-y-px disabled:opacity-70",
      ].join(" ")}
    >
      {isRecording && (
        <span
          aria-hidden
          className="absolute inset-0 animate-ping rounded-full bg-sage-400/30"
        />
      )}
      <span
        aria-hidden
        className={
          isRecording
            ? "h-7 w-7 rounded-md bg-white shadow-sm"
            : "h-9 w-9 rounded-full bg-white/95 shadow-sm transition group-hover:scale-105"
        }
      />
    </button>
  );
}
