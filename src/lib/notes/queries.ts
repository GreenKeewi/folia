import type { SupabaseClient } from "@supabase/supabase-js";
import { RECORDING_AUDIO_BUCKET } from "@/lib/audio/upload";
import { mintRecordingAudioUrl } from "@/lib/audio/signed-url";
import { noteSnippet } from "./blocks";
import {
  toNoteBlock,
  type Folder,
  type NoteBlock,
  type NoteBlockRow,
  type NoteDetail,
  type NoteSummary,
} from "./types";

export type { Folder, NoteBlock, NoteBlockRow, NoteDetail, NoteSummary };

/**
 * Every query here goes through the user-scoped client, so the own-row-only RLS
 * policies are what enforce ownership — none of these add a `user_id` filter of
 * their own, and none of them may be run with the service-role key.
 */

const BLOCK_COLUMNS = "id, type, content, order, timestamp_start, timestamp_end";

export type DurationBucket = "short" | "medium" | "long";

export type NoteStatus = "active" | "archived" | "all";

export interface ListNotesOptions {
  folderId?: string | null;
  search?: string | null;
  subjectId?: string | null;
  durationBucket?: DurationBucket | null;
  recentlyEdited?: boolean | null;
  unreadOnly?: boolean | null;
  /** Defaults to "active" — archived notes are hidden from the main gallery unless asked for. */
  status?: NoteStatus | null;
}

const RECENTLY_EDITED_WINDOW_DAYS = 7;

/**
 * Loads the gallery's notes, optionally filtered by folder and/or a full-text
 * search term. Titles and transcripts live in different tables with no single
 * indexed column spanning both, so search resolves matching ids from each side
 * and unions them in the app layer before loading the notes themselves.
 *
 * Both `fts` filters hit an index: `notes.title_search` is a stored tsvector,
 * and PostgREST converts the jsonb `content->>text` with `to_tsvector`, which
 * is exactly the expression `note_blocks_transcript_fts_idx` covers.
 */
export async function listNotes(
  supabase: SupabaseClient,
  {
    folderId,
    search,
    subjectId,
    durationBucket,
    recentlyEdited,
    unreadOnly,
    status = "active",
  }: ListNotesOptions = {},
): Promise<NoteSummary[]> {
  const term = toTsQuery(search ?? "");

  let matchingIds: string[] | null = null;
  if (term) {
    matchingIds = await searchNoteIds(supabase, term);
    if (matchingIds.length === 0) return [];
  }

  let durationRange: { min: number | null; max: number | null } | null = null;
  if (durationBucket) {
    durationRange = await durationBucketRange(supabase, durationBucket);
  }

  let query = supabase
    .from("notes")
    .select("id, title, created_at, duration_seconds, folder_id, archived_at")
    .order("created_at", { ascending: false });

  if (folderId) query = query.eq("folder_id", folderId);
  if (matchingIds) query = query.in("id", matchingIds);
  if (subjectId) query = query.eq("subject_id", subjectId);
  if (status === "active") query = query.is("archived_at", null);
  if (status === "archived") query = query.not("archived_at", "is", null);
  if (recentlyEdited) {
    const since = new Date();
    since.setDate(since.getDate() - RECENTLY_EDITED_WINDOW_DAYS);
    query = query.gte("updated_at", since.toISOString());
  }
  if (unreadOnly) query = query.is("opened_at", null);
  if (durationRange) {
    if (durationRange.min !== null) query = query.gt("duration_seconds", durationRange.min);
    if (durationRange.max !== null) query = query.lte("duration_seconds", durationRange.max);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as RawNoteSummary[];
  const snippets = await fetchSnippets(
    supabase,
    rows.map((row) => row.id),
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    snippet: snippets.get(row.id) ?? null,
    createdAt: row.created_at,
    durationSeconds: row.duration_seconds,
    folderId: row.folder_id,
    archivedAt: row.archived_at,
  }));
}

async function searchNoteIds(
  supabase: SupabaseClient,
  term: string,
): Promise<string[]> {
  const [titles, transcripts] = await Promise.all([
    supabase
      .from("notes")
      .select("id")
      .textSearch("title_search", term, { config: "english" }),
    supabase
      .from("note_blocks")
      .select("note_id")
      .eq("type", "transcript")
      .textSearch("content->>text", term, { config: "english" }),
  ]);

  if (titles.error) throw new Error(titles.error.message);
  if (transcripts.error) throw new Error(transcripts.error.message);

  const ids = new Set<string>();
  for (const row of titles.data ?? []) ids.add((row as { id: string }).id);
  for (const row of transcripts.data ?? []) {
    ids.add((row as { note_id: string }).note_id);
  }

  return [...ids];
}

/**
 * The card preview. Summary and transcript blocks are fetched for every note in
 * one round trip rather than embedding all blocks in the list query, which
 * would drag whole transcripts into a view that shows one line of each.
 */
async function fetchSnippets(
  supabase: SupabaseClient,
  noteIds: string[],
): Promise<Map<string, string>> {
  if (noteIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from("note_blocks")
    .select(`note_id, ${BLOCK_COLUMNS}`)
    .in("type", ["summary", "transcript"])
    .in("note_id", noteIds)
    .order("order", { ascending: true });

  if (error) throw new Error(error.message);

  const grouped = new Map<string, NoteBlock[]>();
  for (const row of (data ?? []) as (NoteBlockRow & { note_id: string })[]) {
    const blocks = grouped.get(row.note_id) ?? [];
    blocks.push(toNoteBlock(row));
    grouped.set(row.note_id, blocks);
  }

  const snippets = new Map<string, string>();
  for (const [noteId, blocks] of grouped) {
    const snippet = noteSnippet(blocks);
    if (snippet) snippets.set(noteId, snippet);
  }
  return snippets;
}

export async function listFolders(
  supabase: SupabaseClient,
): Promise<Folder[]> {
  const { data, error } = await supabase
    .from("folders")
    .select("id, name, color, created_at")
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);

  return ((data ?? []) as RawFolder[]).map(toFolder);
}

/**
 * Computes the (min, max] duration bounds for one of the three terciles
 * over the user's full set of timed notes — not the currently-filtered
 * subset, so the buckets reflect the user's overall recording habits
 * regardless of which other filters are active. Notes with a null
 * duration are excluded from the percentile calculation entirely (they
 * can't be bucketed).
 */
async function durationBucketRange(
  supabase: SupabaseClient,
  bucket: DurationBucket,
): Promise<{ min: number | null; max: number | null }> {
  const { data, error } = await supabase
    .from("notes")
    .select("duration_seconds")
    .not("duration_seconds", "is", null);

  if (error) throw new Error(error.message);

  const durations = ((data ?? []) as { duration_seconds: number }[])
    .map((row) => row.duration_seconds)
    .sort((a, b) => a - b);

  if (durations.length === 0) return { min: null, max: null };

  const p33 = percentile(durations, 1 / 3);
  const p67 = percentile(durations, 2 / 3);

  if (bucket === "short") return { min: null, max: p33 };
  if (bucket === "medium") return { min: p33, max: p67 };
  return { min: p67, max: null };
}

/** Linear-interpolation percentile over an already-sorted array. */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0];
  const index = p * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

/**
 * Marks a note as opened, once. Guarded by reading `opened_at` first so
 * repeat views of the same note don't keep rewriting the column — unlike
 * `updated_at`, this is not trigger-maintained, because it must only be
 * set the first time, not on every note mutation.
 *
 * Returns whether the note had already been opened *before* this call, so
 * callers can distinguish a first-ever view (opened_at was null) from a
 * repeat view — used to pick the note page's default tab (Transcript on
 * first view, Summary on a repeat view).
 */
export async function markNoteOpened(
  supabase: SupabaseClient,
  noteId: string,
): Promise<{ alreadyOpened: boolean }> {
  const { data, error } = await supabase
    .from("notes")
    .select("opened_at")
    .eq("id", noteId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  const alreadyOpened = Boolean(data && (data as { opened_at: string | null }).opened_at);
  if (!data || alreadyOpened) return { alreadyOpened };

  const { error: updateError } = await supabase
    .from("notes")
    .update({ opened_at: new Date().toISOString() })
    .eq("id", noteId);

  if (updateError) throw new Error(updateError.message);
  return { alreadyOpened: false };
}

export interface SubjectOption {
  id: string;
  label: string;
}

/** The filter bar's Subject options: every subject the user's notes have been classified into. */
export async function listSubjectLabels(
  supabase: SupabaseClient,
): Promise<SubjectOption[]> {
  const { data, error } = await supabase
    .from("subjects")
    .select("id, label")
    .order("label", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as SubjectOption[];
}

export async function createFolder(
  supabase: SupabaseClient,
  { userId, name, color }: { userId: string; name: string; color?: string | null },
): Promise<Folder> {
  const { data, error } = await supabase
    .from("folders")
    .insert({ user_id: userId, name, color: color ?? null })
    .select("id, name, color, created_at")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not create that folder.");
  }

  return toFolder(data as RawFolder);
}

/**
 * Inserts an empty note row up front, before recording starts, so "New note"
 * can navigate straight into `/notes/[noteId]` in recording mode. The final
 * save (`saveFinalizedNote`) fills this row in via UPDATE once recording
 * finishes.
 */
export async function createDraftNote(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: userId,
      title: null,
      duration_seconds: null,
      audio_url: null,
      folder_id: null,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not create that note.");
  }

  return { id: (data as { id: string }).id };
}

export async function getNote(
  supabase: SupabaseClient,
  noteId: string,
): Promise<NoteDetail | null> {
  const [note, blocks] = await Promise.all([
    supabase
      .from("notes")
      .select(
        "id, title, created_at, updated_at, duration_seconds, audio_url, folder_id, status, processing_error",
      )
      .eq("id", noteId)
      .maybeSingle(),
    supabase
      .from("note_blocks")
      .select(BLOCK_COLUMNS)
      .eq("note_id", noteId)
      .order("order", { ascending: true }),
  ]);

  if (note.error) throw new Error(note.error.message);
  if (!note.data) return null;
  if (blocks.error) throw new Error(blocks.error.message);

  const row = note.data as RawNoteDetail;

  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    durationSeconds: row.duration_seconds,
    audioUrl: await mintRecordingAudioUrl(supabase, row.audio_url),
    folderId: row.folder_id,
    blocks: ((blocks.data ?? []) as NoteBlockRow[]).map(toNoteBlock),
    status: row.status,
    processingError: row.processing_error,
  };
}

/**
 * Creates a note row for an audio upload already in flight: the file has
 * been accepted and is being written to storage/transcribed, so the note
 * exists (and is navigable to) before that work finishes. Mirrors
 * `createDraftNote`, but starts in `processing` rather than the recording
 * flow's implicit default so the note page can show a processing view
 * instead of the record dock.
 *
 * `placeholderTitle` (typically the uploaded filename, sans extension) is
 * shown in the sidebar/gallery and note header while processing, so the
 * note never reads as a bare "Untitled note" — `finalizeNote` overwrites it
 * with the real AI-generated title once transcription/summarization finish.
 *
 * `durationSeconds`, when the client could measure it, drives the ETA shown
 * on the processing view — it's provisional (client-measured, not yet
 * derived from the finalized note) and gets overwritten by the real value
 * once `saveFinalizedNote` runs.
 */
export async function createProcessingNote(
  supabase: SupabaseClient,
  userId: string,
  placeholderTitle: string | null = null,
  durationSeconds: number | null = null,
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("notes")
    .insert({
      user_id: userId,
      title: placeholderTitle,
      duration_seconds: durationSeconds,
      audio_url: null,
      folder_id: null,
      status: "processing",
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not create that note.");
  }

  return { id: (data as { id: string }).id };
}

export async function setNoteAudioPath(
  supabase: SupabaseClient,
  noteId: string,
  audioPath: string,
): Promise<void> {
  const { error } = await supabase
    .from("notes")
    .update({ audio_url: audioPath })
    .eq("id", noteId);

  if (error) throw new Error(error.message);
}

export async function markNoteProcessingFailed(
  supabase: SupabaseClient,
  noteId: string,
  message: string,
): Promise<void> {
  const { error } = await supabase
    .from("notes")
    .update({ status: "failed", processing_error: message })
    .eq("id", noteId);

  if (error) throw new Error(error.message);
}

/** Resets a failed upload back to `processing` so its background job can be re-run. */
export async function resetNoteProcessing(
  supabase: SupabaseClient,
  noteId: string,
): Promise<void> {
  const { error } = await supabase
    .from("notes")
    .update({ status: "processing", processing_error: null })
    .eq("id", noteId);

  if (error) throw new Error(error.message);
}

export async function updateNoteBlockContent(
  supabase: SupabaseClient,
  blockId: string,
  content: unknown,
): Promise<void> {
  const { error } = await supabase
    .from("note_blocks")
    .update({ content })
    .eq("id", blockId);

  if (error) throw new Error(error.message);
}

export async function updateNoteTitle(
  supabase: SupabaseClient,
  noteId: string,
  title: string,
): Promise<void> {
  const { error } = await supabase
    .from("notes")
    .update({ title })
    .eq("id", noteId);

  if (error) throw new Error(error.message);
}

/**
 * Deletes a note. `note_blocks` and `tags` rows cascade at the DB level, but
 * there is no cascade from `notes` to `storage.objects` — so the recording's
 * storage path is read first and removed after the row delete. Cleanup is
 * best-effort, mirroring the best-effort upload: a storage failure must never
 * resurrect a note the user already deleted (it only leaves an orphaned
 * object for a future sweep). Legacy rows that predate path-based
 * `audio_url` hold full URLs and have nothing in storage to remove.
 */
export async function deleteNote(
  supabase: SupabaseClient,
  noteId: string,
): Promise<void> {
  const { data } = await supabase
    .from("notes")
    .select("audio_url")
    .eq("id", noteId)
    .maybeSingle();

  const { error } = await supabase.from("notes").delete().eq("id", noteId);
  if (error) throw new Error(error.message);

  const audioPath = (data as { audio_url: string | null } | null)?.audio_url;
  if (!audioPath || /^https?:\/\//i.test(audioPath)) return;

  const { error: removeError } = await supabase.storage
    .from(RECORDING_AUDIO_BUCKET)
    .remove([audioPath]);
  if (removeError) {
    // Orphaned object, not a failed delete — the note row is already gone.
    console.error("Note audio cleanup failed:", removeError.message);
  }
}

/**
 * Archives a note and stamps its hard-delete deadline in the same write.
 * The deadline is computed from the retention setting at this instant —
 * changing the setting later never reschedules already-archived notes.
 * `retentionDays` of 0 (or less) means "never auto-delete" (null deadline).
 */
export async function archiveNote(
  supabase: SupabaseClient,
  noteId: string,
  retentionDays: number,
): Promise<void> {
  const archivedAt = new Date();
  const scheduledDeleteAt =
    retentionDays > 0
      ? new Date(archivedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  const { error } = await supabase
    .from("notes")
    .update({
      archived_at: archivedAt.toISOString(),
      scheduled_delete_at: scheduledDeleteAt,
    })
    .eq("id", noteId);

  if (error) throw new Error(error.message);
}

/**
 * Restores an archived note. The hard-delete deadline is cleared in the same
 * write — a lingering `scheduled_delete_at` on an active note would let the
 * sweep silently delete it weeks later.
 */
export async function unarchiveNote(
  supabase: SupabaseClient,
  noteId: string,
): Promise<void> {
  const { error } = await supabase
    .from("notes")
    .update({ archived_at: null, scheduled_delete_at: null })
    .eq("id", noteId);

  if (error) throw new Error(error.message);
}

/**
 * Permanently deletes an archived note right away, bypassing the retention
 * window. Shares `deleteNote`'s storage cleanup so a manual "delete forever"
 * from the archive view doesn't orphan the recording either.
 */
export async function deleteNoteNow(
  supabase: SupabaseClient,
  noteId: string,
): Promise<void> {
  await deleteNote(supabase, noteId);
}

interface RawNoteSummary {
  id: string;
  title: string | null;
  created_at: string;
  duration_seconds: number | null;
  folder_id: string | null;
  archived_at: string | null;
}

interface RawNoteDetail {
  id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
  duration_seconds: number | null;
  audio_url: string | null;
  folder_id: string | null;
  status: NoteDetail["status"];
  processing_error: string | null;
}

interface RawFolder {
  id: string;
  name: string;
  color: string | null;
  created_at: string;
}

function toFolder(row: RawFolder): Folder {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
  };
}

/**
 * Turns a free-text search box entry into a `tsquery` string. Punctuation is
 * stripped rather than escaped: anything left through would be parsed as
 * tsquery syntax (`&`, `|`, `!`, `:*`) and a stray operator makes Postgres
 * reject the whole query with a syntax error.
 */
function toTsQuery(term: string): string {
  return term
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .join(" & ");
}
