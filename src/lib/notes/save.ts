import type { SupabaseClient } from "@supabase/supabase-js";
import type { FinalizedNote } from "@/lib/finalize/types";
import type { StructuredBlock } from "@/components/record/types";

export interface SaveNoteInput {
  userId: string;
  transcript: string;
  blocks: StructuredBlock[];
  finalizedNote: FinalizedNote;
  durationSeconds?: number;
  /**
   * Storage path (`<uid>/<uuid>.webm`) of the full recording in the private
   * `note-audio` bucket, produced by `uploadRecordingAudio`
   * (src/lib/audio/upload.ts). Signed playback URLs are minted per note
   * view — never persisted. `null`/`undefined` when the upload failed or
   * was skipped — the note still saves, just without playback (see
   * AudioPlayer's no-audio state).
   */
  audioUrl?: string | null;
  folderId?: string | null;
  /** When set, updates this existing (draft) note row instead of inserting a new one. */
  noteId?: string;
}

export interface SaveNoteResult {
  noteId: string;
  /** Non-fatal problems: the note itself saved, but some blocks/tags didn't. */
  warnings: string[];
}

export class SaveNoteError extends Error {}

/**
 * Persists a finalized recording as a `notes` row plus its `note_blocks` and
 * `tags`. The note row is the source of truth for "this note exists" — if it
 * fails to insert, the whole save fails loudly. Once the note exists, block
 * and tag inserts are best-effort: a failure there is reported back as a
 * warning rather than thrown, so a flaky block insert can't make an
 * otherwise-successful recording look lost. Callers should surface
 * `warnings` to the user (e.g. "saved, but a couple of pieces didn't make
 * it — you can still find your note").
 */
export async function saveFinalizedNote(
  supabase: SupabaseClient,
  input: SaveNoteInput,
): Promise<SaveNoteResult> {
  const { userId, transcript, blocks, finalizedNote, durationSeconds, audioUrl, folderId, noteId: existingNoteId } =
    input;

  let noteId: string;

  if (existingNoteId) {
    const { data: updatedRow, error: updateError } = await supabase
      .from("notes")
      .update({
        title: finalizedNote.title ?? "Untitled note",
        duration_seconds: durationSeconds ?? null,
        audio_url: audioUrl ?? null,
      })
      .eq("id", existingNoteId)
      .eq("user_id", userId)
      .select("id")
      .single();

    if (updateError || !updatedRow) {
      throw new SaveNoteError(
        updateError?.message ?? "Could not save this note.",
      );
    }

    noteId = updatedRow.id as string;
  } else {
    const { data: noteRow, error: noteError } = await supabase
      .from("notes")
      .insert({
        user_id: userId,
        title: finalizedNote.title ?? "Untitled note",
        duration_seconds: durationSeconds ?? null,
        audio_url: audioUrl ?? null,
        folder_id: folderId ?? null,
      })
      .select("id")
      .single();

    if (noteError || !noteRow) {
      throw new SaveNoteError(
        noteError?.message ?? "Could not save this note.",
      );
    }

    noteId = noteRow.id as string;
  }

  const warnings: string[] = [];

  const blockRows = buildBlockRows({ transcript, blocks, finalizedNote, noteId });

  if (blockRows.length > 0) {
    const { error: blocksError } = await supabase
      .from("note_blocks")
      .insert(blockRows);
    if (blocksError) {
      warnings.push(
        "Some of this note's content couldn't be saved. The note itself is safe.",
      );
    }
  }

  const tags = (finalizedNote.tags ?? []).filter((tag) => tag.trim().length > 0);
  if (tags.length > 0) {
    const { error: tagsError } = await supabase
      .from("tags")
      .insert(tags.map((label) => ({ note_id: noteId, label })));
    if (tagsError) {
      warnings.push("Some topic tags couldn't be saved.");
    }
  }

  if (finalizedNote.subject && finalizedNote.subject.trim()) {
    try {
      const subjectId = await resolveSubjectId(supabase, userId, finalizedNote.subject.trim());
      const { error: subjectError } = await supabase
        .from("notes")
        .update({ subject_id: subjectId })
        .eq("id", noteId);
      if (subjectError) throw new Error(subjectError.message);
    } catch {
      warnings.push("This note's subject couldn't be saved.");
    }
  }

  return { noteId, warnings };
}

/**
 * Finds the user's existing subject row for this label, or creates one.
 * Two round trips (select, then insert-on-miss) rather than a single
 * upsert: the unique `(user_id, label)` index still guards against a
 * race inserting a duplicate, but a plain select-then-insert keeps the
 * happy path (label already exists) a single read, matching how this
 * file already treats tags/blocks as separate, independently-failable
 * writes rather than one large transaction.
 */
async function resolveSubjectId(
  supabase: SupabaseClient,
  userId: string,
  label: string,
): Promise<string> {
  const { data: existing, error: selectError } = await supabase
    .from("subjects")
    .select("id")
    .eq("user_id", userId)
    .eq("label", label)
    .maybeSingle();

  if (selectError) throw new Error(selectError.message);
  if (existing) return (existing as { id: string }).id;

  const { data: created, error: insertError } = await supabase
    .from("subjects")
    .insert({ user_id: userId, label })
    .select("id")
    .single();

  if (insertError || !created) {
    throw new Error(insertError?.message ?? "Could not create subject.");
  }
  return (created as { id: string }).id;
}

function buildBlockRows({
  transcript,
  blocks,
  finalizedNote,
  noteId,
}: {
  transcript: string;
  blocks: StructuredBlock[];
  finalizedNote: FinalizedNote;
  noteId: string;
}) {
  const rows: {
    note_id: string;
    type: string;
    content: Record<string, unknown>;
    order: number;
    timestamp_start: number | null;
    timestamp_end: number | null;
  }[] = [];
  let order = 0;

  const push = (
    type: string,
    content: Record<string, unknown>,
    timestampStart: number | null = null,
    timestampEnd: number | null = null,
  ) => {
    rows.push({
      note_id: noteId,
      type,
      content,
      order: order++,
      timestamp_start: timestampStart,
      timestamp_end: timestampEnd,
    });
  };

  if (transcript.trim()) {
    push("transcript", { text: transcript });
  }

  if (finalizedNote.summary) {
    push("summary", { text: finalizedNote.summary });
  }

  if (finalizedNote.todos.length > 0) {
    push("todo", {
      items: finalizedNote.todos.map((todo) => ({
        text: todo.text,
        done: todo.done,
        trigger: todo.trigger ?? null,
      })),
    });
  }

  for (const block of blocks) {
    if (block.kind === "latex") {
      push("formula", { source: block.source });
    } else if (block.kind === "mermaid") {
      push("diagram", { source: block.source });
    } else if (block.kind === "chart") {
      push("chart", { title: block.title ?? null, points: block.points });
    }
  }

  if (finalizedNote.flashcards && finalizedNote.flashcards.length > 0) {
    push("flashcard", { cards: finalizedNote.flashcards });
  }

  return rows;
}
