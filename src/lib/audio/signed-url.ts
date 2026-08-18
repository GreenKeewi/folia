import type { SupabaseClient } from "@supabase/supabase-js";
import { RECORDING_AUDIO_BUCKET } from "@/lib/audio/upload";

/**
 * Signed-URL TTL for note playback. Short enough that a leaked URL stops
 * working within a listening session's lifetime, long enough that it
 * survives a normal play + seek without re-signing.
 */
export const AUDIO_SIGNED_URL_TTL_SECONDS = 60 * 60;

export type MintRecordingAudioUrl = (
  supabase: SupabaseClient,
  audioUrl: string | null,
) => Promise<string | null>;

/**
 * `notes.audio_url` stores the recording's storage path
 * (`<uid>/<uuid>.webm`). At note-view time we exchange that path for a
 * short-lived signed URL the `<audio>` element can play — nothing about
 * this credential is persisted, so a leaked value (DB dump, logs, network
 * tab screenshot) grants at most one hour of access instead of a decade.
 *
 * Rows written before this scheme (a full `http…` URL) pass through
 * unchanged. Any failure mints `null`, which AudioPlayer renders as the
 * no-audio state — a signing hiccup never blocks reading the note.
 */
export const mintRecordingAudioUrl: MintRecordingAudioUrl = async (
  supabase,
  audioUrl,
) => {
  if (!audioUrl) return null;
  if (/^https?:\/\//i.test(audioUrl)) return audioUrl;

  const { data, error } = await supabase.storage
    .from(RECORDING_AUDIO_BUCKET)
    .createSignedUrl(audioUrl, AUDIO_SIGNED_URL_TTL_SECONDS);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
};
