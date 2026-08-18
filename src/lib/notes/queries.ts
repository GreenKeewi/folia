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

export interface ListNotesOptions {
  folderId?: string | null;
  search?: string | null;
  tagLabels?: string[] | null;
}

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
  { folderId, search, tagLabels }: ListNotesOptions = {},
): Promise<NoteSummary[]> {
  const term = toTsQuery(search ?? "");

  let tagMatchingIds: string[] | null = null;
  if (tagLabels && tagLabels.length > 0) {
    tagMatchingIds = await tagNoteIds(supabase, tagLabels);
    if (tagMatchingIds.length === 0) return [];
  }

  let matchingIds: string[] | null = null;
  if (term) {
    matchingIds = await searchNoteIds(supabase, term);
    if (matchingIds.length === 0) return [];
  }

  let query = supabase
    .from("notes")
    .select("id, title, created_at, duration_seconds, folder_id, tags(label)")
    .order("created_at", { ascending: false });

  if (folderId) query = query.eq("folder_id", folderId);
  if (matchingIds) query = query.in("id", matchingIds);
  if (tagMatchingIds) query = query.in("id", tagMatchingIds);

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
    tags: (row.tags ?? []).map((tag) => tag.label),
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
 * Resolves which notes carry any of the given tag labels — OR/union
 * semantics. Freeform per-note tags (no shared catalog) make AND nearly
 * always empty once a user selects two chips, so union is the filter a
 * multi-select chip list should apply here.
 */
async function tagNoteIds(
  supabase: SupabaseClient,
  labels: string[],
): Promise<string[]> {
  const { data, error } = await supabase
    .from("tags")
    .select("note_id")
    .in("label", labels);

  if (error) throw new Error(error.message);

  const ids = new Set<string>();
  for (const row of (data ?? []) as { note_id: string }[]) ids.add(row.note_id);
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
 * The sidebar's chip vocabulary: every distinct tag label across the
 * user's notes. There's no separate tag-catalog table (see
 * 20260814000400_create_tags.sql) — labels live only on `tags` rows — so
 * this dedupes in the app layer rather than a SQL DISTINCT, since
 * PostgREST doesn't expose one directly through the client.
 */
export async function listTagLabels(supabase: SupabaseClient): Promise<string[]> {
  const { data, error } = await supabase.from("tags").select("label");
  if (error) throw new Error(error.message);

  const labels = new Set<string>();
  for (const row of (data ?? []) as { label: string }[]) labels.add(row.label);
  return [...labels].sort((a, b) => a.localeCompare(b));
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

export async function getNote(
  supabase: SupabaseClient,
  noteId: string,
): Promise<NoteDetail | null> {
  const [note, blocks, tags] = await Promise.all([
    supabase
      .from("notes")
      .select(
        "id, title, created_at, updated_at, duration_seconds, audio_url, folder_id",
      )
      .eq("id", noteId)
      .maybeSingle(),
    supabase
      .from("note_blocks")
      .select(BLOCK_COLUMNS)
      .eq("note_id", noteId)
      .order("order", { ascending: true }),
    supabase.from("tags").select("label").eq("note_id", noteId),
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
    tags: ((tags.data ?? []) as { label: string }[]).map((tag) => tag.label),
    blocks: ((blocks.data ?? []) as NoteBlockRow[]).map(toNoteBlock),
  };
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

interface RawNoteSummary {
  id: string;
  title: string | null;
  created_at: string;
  duration_seconds: number | null;
  folder_id: string | null;
  tags: { label: string }[] | null;
}

interface RawNoteDetail {
  id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
  duration_seconds: number | null;
  audio_url: string | null;
  folder_id: string | null;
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
