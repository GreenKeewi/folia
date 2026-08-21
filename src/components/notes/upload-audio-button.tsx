"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { requestUploadAudio } from "@/lib/notes/client";
import { AUDIO_FILE_PICKER_ACCEPT, validateAudioFile } from "@/lib/audio/upload-file";

export interface UploadAudioButtonProps {
  /** Render function so callers (sidebar, gallery) keep full control of the button's markup/styling. */
  children: (state: { uploading: boolean; onClick: () => void }) => React.ReactNode;
  /** Injectable for tests. */
  requestUpload?: typeof requestUploadAudio;
}

/**
 * Reads a local audio file's duration via a throwaway `<audio>` element.
 * Best-effort and deliberately capped short: metadata for a local file
 * loads near-instantly in every real browser, so this exists only to catch
 * the rare codec that never fires `loadedmetadata` — it must never become a
 * meaningful delay before the actual upload starts. Callers treat `null` as
 * "unknown" rather than an error; the upload proceeds either way, just
 * without an ETA on the processing view.
 */
function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => URL.revokeObjectURL(url);
    const timeout = setTimeout(() => {
      cleanup();
      resolve(null);
    }, 800);
    audio.addEventListener("loadedmetadata", () => {
      clearTimeout(timeout);
      cleanup();
      resolve(Number.isFinite(audio.duration) ? audio.duration : null);
    });
    audio.addEventListener("error", () => {
      clearTimeout(timeout);
      cleanup();
      resolve(null);
    });
    audio.src = url;
  });
}

/**
 * Headless file-picker + upload trigger shared by the sidebar and the
 * `/notes` gallery header, so both "Upload audio" buttons go through the
 * same validation and navigation behavior without duplicating it. Renders
 * nothing of its own — callers supply the visible button via `children`.
 */
export function UploadAudioButton({
  children,
  requestUpload = requestUploadAudio,
}: UploadAudioButtonProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = () => {
    if (uploading) return;
    setError(null);
    inputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;

    const validation = validateAudioFile(file);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const durationSeconds = await readAudioDuration(file);
      const { noteId } = await requestUpload(file, durationSeconds);
      router.push(`/notes/${noteId}`);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error && uploadError.message
          ? uploadError.message
          : "We couldn't upload that file. Please try again.",
      );
      setUploading(false);
    }
  };

  return (
    <>
      {/* handleClick only dereferences inputRef inside its own body (run on
          click, not during this render) — react-hooks/refs can't see that a
          render-prop value is a callback rather than an immediate ref read. */}
      {/* eslint-disable-next-line react-hooks/refs */}
      {children({ uploading, onClick: handleClick })}
      <input
        ref={inputRef}
        type="file"
        accept={AUDIO_FILE_PICKER_ACCEPT}
        className="sr-only"
        aria-hidden
        tabIndex={-1}
        onChange={handleFileChange}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </>
  );
}
