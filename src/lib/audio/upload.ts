import { createBrowserSupabaseClient } from "@/lib/supabase/client";

const AUDIO_BUCKET = "note-audio";

/**
 * `notes.audio_url` stores the object's storage PATH (`<uid>/<uuid>.webm`),
 * never a signed URL. Signed URLs are minted per note view with a short
 * expiry (see `mintRecordingAudioUrl` in src/lib/notes/queries.ts) so no
 * long-lived bearer credential for a recording is ever persisted — the
 * bucket is private because recordings can contain sensitive speech.
 */
export const RECORDING_AUDIO_BUCKET = AUDIO_BUCKET;

/**
 * Supabase Storage objects are capped (50MB on the default tier); larger
 * direct uploads are rejected by the platform. Skipping the upload up front
 * surfaces "no audio" deterministically instead of a silent failure after a
 * long upload attempt.
 */
export const MAX_RECORDING_BYTES = 50 * 1024 * 1024;

export type UploadRecordingAudio = (
  blob: Blob,
) => Promise<{ path: string } | { skipped: "too-large" } | null>;

/**
 * Uploads the full recording to Supabase Storage under the current user's
 * folder and returns the object's storage path for the `notes.audio_url`
 * column. Best-effort: callers should treat a `null` result (auth lookup
 * failed, upload failed, recording too large to keep) as "no audio" rather
 * than failing the whole note save over it.
 */
export const uploadRecordingAudio: UploadRecordingAudio = async (blob) => {
  if (blob.size === 0) return null;
  if (blob.size > MAX_RECORDING_BYTES) return { skipped: "too-large" };

  const supabase = createBrowserSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const path = `${user.id}/${crypto.randomUUID()}.${extensionFor(blob.type)}`;

  const { error: uploadError } = await supabase.storage
    .from(AUDIO_BUCKET)
    .upload(path, blob, { contentType: blob.type || "audio/webm" });
  if (uploadError) return null;

  return { path };
};

function extensionFor(mimeType: string): string {
  if (mimeType.includes("mp4")) return "mp4";
  return "webm";
}
