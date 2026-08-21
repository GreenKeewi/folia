import type { SupabaseClient } from "@supabase/supabase-js";
import type { SummaryMode, SummaryModeContent } from "@/lib/structure/summary";

/**
 * Cache reads/writes for `note_summaries`. RLS (joined through `notes`) is
 * what enforces ownership — callers must use the user-scoped client, never
 * the service-role key, same convention as src/lib/notes/queries.ts.
 */

export async function getCachedSummary(
  supabase: SupabaseClient,
  noteId: string,
  mode: SummaryMode,
): Promise<SummaryModeContent | null> {
  const { data, error } = await supabase
    .from("note_summaries")
    .select("content")
    .eq("note_id", noteId)
    .eq("mode", mode)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return (data as { content: SummaryModeContent }).content;
}

export async function saveSummary(
  supabase: SupabaseClient,
  noteId: string,
  mode: SummaryMode,
  content: SummaryModeContent,
): Promise<void> {
  const { error } = await supabase
    .from("note_summaries")
    .upsert({ note_id: noteId, mode, content, updated_at: new Date().toISOString() });

  if (error) throw new Error(error.message);
}

/**
 * Invalidates every cached mode for a note — used when recording stops and
 * the transcript changes, so a stale summary from an earlier, shorter
 * transcript is never served again.
 */
export async function clearCachedSummaries(
  supabase: SupabaseClient,
  noteId: string,
): Promise<void> {
  const { error } = await supabase.from("note_summaries").delete().eq("note_id", noteId);
  if (error) throw new Error(error.message);
}
