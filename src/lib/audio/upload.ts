import { createAnonClient } from "@/lib/supabase/client";

const AUDIO_BUCKET = "note-audio";

/**
 * `notes.audio_url` is a plain string the `<audio>` element reads directly
 * (see AudioPlayer), so rather than re-signing on every note view, we mint
 * one signed URL with a long expiry at upload time. The bucket is private —
 * recordings can contain sensitive speech — so a public URL isn't an option.
 */
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 365 * 10;

export type UploadRecordingAudio = (blob: Blob) => Promise<string | null>;

/**
 * Uploads the full recording to Supabase Storage under the current user's
 * folder and returns a long-lived signed URL for the `notes.audio_url`
 * column. Best-effort: callers should treat a `null` result (auth lookup
 * failed, upload failed, signing failed) as "no audio" rather than failing
 * the whole note save over it.
 */
export const uploadRecordingAudio: UploadRecordingAudio = async (blob) => {
  if (blob.size === 0) return null;

  const supabase = createAnonClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const path = `${user.id}/${crypto.randomUUID()}.${extensionFor(blob.type)}`;

  const { error: uploadError } = await supabase.storage
    .from(AUDIO_BUCKET)
    .upload(path, blob, { contentType: blob.type || "audio/webm" });
  if (uploadError) return null;

  const { data, error: signError } = await supabase.storage
    .from(AUDIO_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (signError || !data) return null;

  return data.signedUrl;
};

function extensionFor(mimeType: string): string {
  if (mimeType.includes("mp4")) return "mp4";
  return "webm";
}
