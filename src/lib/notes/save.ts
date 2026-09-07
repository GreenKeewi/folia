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
  const { userId, transcript, blocks, finalizedNote, durationSeconds, audioUrl, folderId } =
    input;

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

  const noteId = noteRow.id as string;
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

  return { noteId, warnings };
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

  // Rides on the `summary` block type rather than a dedicated `study_guide`
  // type: the `note_blocks.type` check constraint has no such value, and the
  // note editor already renders a `summary` block with `sections` as a study
  // guide (see EditableBlock in note-editor.tsx).
  if (finalizedNote.studyGuide && finalizedNote.studyGuide.sections.length > 0) {
    push("summary", {
      heading: "Study guide",
      sections: finalizedNote.studyGuide.sections,
    });
  }

  if (finalizedNote.flashcards && finalizedNote.flashcards.length > 0) {
    push("flashcard", { cards: finalizedNote.flashcards });
  }

  return rows;
}
