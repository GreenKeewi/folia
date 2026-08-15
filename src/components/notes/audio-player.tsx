"use client";

import { forwardRef } from "react";

export interface AudioPlayerHandle {
  seekTo: (seconds: number) => void;
}

/**
 * Audio recording playback, synced to the transcript. `audioUrl` is null
 * when the upload failed/was skipped for this recording, or when a note
 * predates audio persistence. In that case this renders a plain
 * disabled-state message instead of a broken player, so the note is still
 * fully usable.
 */
export const AudioPlayer = forwardRef<HTMLAudioElement, { audioUrl: string | null }>(
  function AudioPlayer({ audioUrl }, ref) {
    if (!audioUrl) {
      return (
        <p
          data-testid="audio-player-unavailable"
          className="rounded-xl border border-stone-200/70 bg-canvas-raised px-4 py-3 text-sm text-stone-500"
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
