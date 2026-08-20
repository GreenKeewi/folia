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
      const { noteId } = await requestUpload(file);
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
