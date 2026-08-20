"use client";

import { forwardRef } from "react";

export interface AudioPlayerHandle {
  seekTo: (seconds: number) => void;
}

/**
 * Audio playback, synced to the transcript. `audioUrl` is a short-lived
 * signed URL minted at note-view time (or null when no recording was
 * saved / signing failed) — the note is still fully usable without it.
 */
export const AudioPlayer = forwardRef<HTMLAudioElement, { audioUrl: string | null }>(
  function AudioPlayer({ audioUrl }, ref) {
    if (!audioUrl) {
      return (
        <p
          data-testid="audio-player-unavailable"
          className="rounded-xl border border-border-default bg-canvas-raised px-4 py-3 text-sm text-stone-500"
        >
          No audio was saved for this note.
        </p>
      );
    }

    return (
      <audio
        ref={ref}
        data-testid="audio-player"
        controls
        preload="metadata"
        src={audioUrl}
        className="w-full"
      >
        Your browser does not support inline audio playback.
      </audio>
    );
  },
);
