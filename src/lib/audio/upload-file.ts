/**
 * Formats accepted for a user-supplied audio file upload, matched to what
 * `src/lib/stt/` already transcribes (Groq Whisper, same as the live
 * recording's chunk pipeline). Kept isolated from `upload.ts` (which
 * uploads the recorder's own `.webm`/`.mp4` blobs) since this list also
 * drives the file picker's `accept` attribute on the client.
 */
export const ACCEPTED_AUDIO_EXTENSIONS = ["mp3", "m4a", "wav", "webm", "ogg"] as const;

export type AcceptedAudioExtension = (typeof ACCEPTED_AUDIO_EXTENSIONS)[number];

const MIME_TO_EXTENSION: Record<string, AcceptedAudioExtension> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "application/ogg": "ogg",
};

/** `<input accept>` value for the upload file picker. */
export const AUDIO_FILE_PICKER_ACCEPT = [
  ...new Set(Object.keys(MIME_TO_EXTENSION)),
  ...ACCEPTED_AUDIO_EXTENSIONS.map((ext) => `.${ext}`),
].join(",");

/**
 * This project's Supabase Storage tier caps individual objects at 50MB
 * (confirmed via the project's storage config; matches `MAX_RECORDING_BYTES`
 * in src/lib/audio/upload.ts for the same reason) — the `note-audio` bucket
 * has no override, so it inherits that project-wide limit. Validating
 * against a higher number here would accept a file our own validation
 * "approved" only to have the actual Storage write reject it, so this must
 * track the real Storage limit, not an arbitrary abuse guard.
 */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export interface AudioFileValidation {
  ok: boolean;
  extension: AcceptedAudioExtension | null;
  error: string | null;
}

/**
 * Validates a candidate upload by MIME type first, falling back to the file
 * extension — browsers report inconsistent (or empty) `type` values for
 * `.m4a`/`.ogg` files depending on OS codec support.
 */
export function validateAudioFile(file: { type: string; name: string; size: number }): AudioFileValidation {
  if (file.size === 0) {
    return { ok: false, extension: null, error: "That file is empty." };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      extension: null,
      error: `That file is too large to upload (max ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB).`,
    };
  }

  const byMime = MIME_TO_EXTENSION[file.type.toLowerCase()];
  const nameExt = file.name.split(".").pop()?.toLowerCase();
  const byName = ACCEPTED_AUDIO_EXTENSIONS.find((ext) => ext === nameExt);
  const extension = byMime ?? byName ?? null;

  if (!extension) {
    return {
      ok: false,
      extension: null,
      error: "Folia can transcribe MP3, M4A, WAV, WebM, or OGG audio files.",
    };
  }

  return { ok: true, extension, error: null };
}

/**
 * Derives a readable placeholder title from an uploaded file's name (e.g.
 * "Econ 101 - Lecture 4.mp3" -> "Econ 101 - Lecture 4"), shown until
 * `finalizeNote` overwrites it with the real AI-generated title. Falls back
 * to a generic label for names that are empty/extension-only once stripped.
 */
export function titleFromFilename(filename: string): string {
  const withoutExtension = filename.replace(/\.[^./\\]+$/, "");
  const cleaned = withoutExtension.replace(/[_-]+/g, " ").trim();
  return cleaned || "Uploaded audio";
}
