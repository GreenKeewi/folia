import { describe, expect, it, vi } from "vitest";
import { saveFinalizedNote, SaveNoteError } from "./save";
import type { FinalizedNote } from "@/lib/finalize/types";

function baseFinalizedNote(overrides: Partial<FinalizedNote> = {}): FinalizedNote {
  return {
    title: "Lecture on tides",
    summary: "The moon pulls the ocean.",
    tags: ["oceanography", "physics"],
    subject: null,
    todos: [{ text: "Read chapter 4", done: false, mergedFrom: ["raw-1"] }],
    educational: { isEducational: true, score: 1, signals: [], counterSignals: [] },
    studyGuide: null,
    flashcards: [{ front: "What causes tides?", back: "The moon's gravity." }],
    errors: [],
    ...overrides,
  };
}

/** Builds a mock Supabase client where `.from(table)` returns a fresh chain. */
function mockSupabase({
  noteError,
  blocksError,
  tagsError,
  existingSubject,
  subjectSelectError,
  subjectInsertError,
  subjectUpdateError,
  draftUpdateError,
  draftUpdateRow,
}: {
  noteError?: { message: string };
  blocksError?: { message: string };
  tagsError?: { message: string };
  /** When set, the subjects select "finds" this row instead of null. */
  existingSubject?: { id: string };
  subjectSelectError?: { message: string };
  subjectInsertError?: { message: string };
  subjectUpdateError?: { message: string };
  /** Error for the draft-note UPDATE-by-id path (distinct from the subject update). */
  draftUpdateError?: { message: string };
  draftUpdateRow?: { id: string } | null;
} = {}) {
  const insertedBlocks: unknown[] = [];
  const insertedTags: unknown[] = [];
  const insertedSubjects: unknown[] = [];
  const noteUpdates: unknown[] = [];
  const draftUpdates: unknown[] = [];
  const deletedBlocksFor: unknown[] = [];
  const deletedTagsFor: unknown[] = [];

  const from = vi.fn((table: string) => {
    if (table === "notes") {
      return {
        insert: () => ({
          select: () => ({
            single: async () =>
              noteError
                ? { data: null, error: noteError }
                : { data: { id: "note-1" }, error: null },
          }),
        }),
        update: (values: unknown) => {
          // Distinguish the draft-save update (has "title") from the
          // subject-id-only update by shape, mirroring how the real code
          // issues two different `.update()` calls on `notes`.
          if (values && typeof values === "object" && "title" in values) {
            draftUpdates.push(values);
            return {
              eq: () => ({
                eq: () => ({
                  select: () => ({
                    single: async () =>
                      draftUpdateError
                        ? { data: null, error: draftUpdateError }
                        : {
                            data: draftUpdateRow ?? { id: "note-1" },
                            error: null,
                          },
                  }),
                }),
              }),
            };
          }
          return {
            eq: async () => {
              noteUpdates.push(values);
              return subjectUpdateError ? { error: subjectUpdateError } : { error: null };
            },
          };
        },
      };
    }
    if (table === "note_blocks") {
      return {
        insert: async (rows: unknown[]) => {
          insertedBlocks.push(...rows);
          return blocksError ? { error: blocksError } : { error: null };
        },
        delete: () => ({
          eq: async (...args: unknown[]) => {
            deletedBlocksFor.push(args);
            return { error: null };
          },
        }),
      };
    }
    if (table === "tags") {
      return {
        insert: async (rows: unknown[]) => {
          insertedTags.push(...rows);
          return tagsError ? { error: tagsError } : { error: null };
        },
        delete: () => ({
          eq: async (...args: unknown[]) => {
            deletedTagsFor.push(args);
            return { error: null };
          },
        }),
      };
    }
    if (table === "subjects") {
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () =>
                subjectSelectError
                  ? { data: null, error: subjectSelectError }
                  : { data: existingSubject ?? null, error: null },
            }),
          }),
        }),
        insert: (row: unknown) => ({
          select: () => ({
            single: async () => {
              insertedSubjects.push(row);
              return subjectInsertError
                ? { data: null, error: subjectInsertError }
                : { data: { id: "subject-new" }, error: null };
            },
          }),
        }),
      };
    }
    throw new Error(`Unexpected table ${table}`);
  });

  return {
    from,
    insertedBlocks,
    insertedTags,
    insertedSubjects,
    noteUpdates,
    draftUpdates,
    deletedBlocksFor,
    deletedTagsFor,
  };
}

describe("saveFinalizedNote", () => {
  it("inserts the note, blocks in order, and tags", async () => {
    const supabase = mockSupabase();

    const result = await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "The moon pulls the ocean into tides.",
      blocks: [{ id: "b1", kind: "latex", source: "E=mc^2" }],
      finalizedNote: baseFinalizedNote(),
      durationSeconds: 120,
    });

    expect(result.noteId).toBe("note-1");
    expect(result.warnings).toHaveLength(0);

    const types = supabase.insertedBlocks.map((b) => (b as { type: string }).type);
    expect(types).toEqual(["transcript", "summary", "todo", "formula", "flashcard"]);

    const orders = supabase.insertedBlocks.map((b) => (b as { order: number }).order);
    expect(orders).toEqual([0, 1, 2, 3, 4]);

    expect(supabase.insertedTags).toEqual([
      { note_id: "note-1", label: "oceanography" },
      { note_id: "note-1", label: "physics" },
    ]);
  });

  it("throws SaveNoteError when the note insert fails", async () => {
    const supabase = mockSupabase({ noteError: { message: "db down" } });

    await expect(
      saveFinalizedNote(supabase as never, {
        userId: "user-1",
        transcript: "hello",
        blocks: [],
        finalizedNote: baseFinalizedNote(),
      }),
    ).rejects.toBeInstanceOf(SaveNoteError);
  });

  it("saves the note and returns a warning when block insert fails, without throwing", async () => {
    const supabase = mockSupabase({ blocksError: { message: "constraint violation" } });

    const result = await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello world",
      blocks: [],
      finalizedNote: baseFinalizedNote(),
    });

    expect(result.noteId).toBe("note-1");
    expect(result.warnings).toContain(
      "Some of this note's content couldn't be saved. The note itself is safe.",
    );
  });

  it("saves the note and returns a warning when tag insert fails", async () => {
    const supabase = mockSupabase({ tagsError: { message: "constraint violation" } });

    const result = await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello world",
      blocks: [],
      finalizedNote: baseFinalizedNote(),
    });

    expect(result.noteId).toBe("note-1");
    expect(result.warnings).toContain("Some topic tags couldn't be saved.");
  });

  it("reuses an existing subject row when the label already exists for this user", async () => {
    const supabase = mockSupabase({ existingSubject: { id: "subject-1" } });

    await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello",
      blocks: [],
      finalizedNote: baseFinalizedNote({ subject: "Calculus" }),
    });

    expect(supabase.insertedSubjects).toHaveLength(0);
    expect(supabase.noteUpdates).toContainEqual({ subject_id: "subject-1" });
  });

  it("creates a new subject row when the label doesn't exist yet for this user", async () => {
    const supabase = mockSupabase();

    await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello",
      blocks: [],
      finalizedNote: baseFinalizedNote({ subject: "New Topic" }),
    });

    expect(supabase.insertedSubjects).toEqual([
      { user_id: "user-1", label: "New Topic" },
    ]);
    expect(supabase.noteUpdates).toContainEqual({ subject_id: "subject-new" });
  });

  it("records a warning, not a thrown error, when subject resolution fails", async () => {
    const supabase = mockSupabase({ subjectSelectError: { message: "boom" } });

    const result = await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello",
      blocks: [],
      finalizedNote: baseFinalizedNote({ subject: "Calculus" }),
    });

    expect(result.warnings).toContain("This note's subject couldn't be saved.");
  });

  it("skips subject resolution entirely when the finalized note has no subject", async () => {
    const supabase = mockSupabase();

    await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello",
      blocks: [],
      finalizedNote: baseFinalizedNote({ subject: null }),
    });

    expect(supabase.noteUpdates).toHaveLength(0);
  });

  it("saves fine when there are no todos, tags, or extra blocks", async () => {
    const supabase = mockSupabase();

    const result = await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "just a transcript",
      blocks: [],
      finalizedNote: baseFinalizedNote({
        todos: [],
        tags: [],
        flashcards: null,
        summary: null,
      }),
    });

    expect(result.noteId).toBe("note-1");
    expect(result.warnings).toHaveLength(0);
    expect(supabase.insertedTags).toHaveLength(0);
    const types = supabase.insertedBlocks.map((b) => (b as { type: string }).type);
    expect(types).toEqual(["transcript"]);
  });

  it("marks the transcript block lost and carries the lost ranges when the STT chain was exhausted", async () => {
    const supabase = mockSupabase();

    await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello world",
      blocks: [],
      finalizedNote: baseFinalizedNote({ todos: [], flashcards: null, summary: null }),
      lostSegments: [{ start: 30, end: null, reason: "All transcription providers failed." }],
    });

    const transcriptRow = supabase.insertedBlocks.find(
      (b) => (b as { type: string }).type === "transcript",
    ) as { content: { status?: string; lostSegments?: unknown } };
    expect(transcriptRow.content.status).toBe("lost");
    expect(transcriptRow.content.lostSegments).toEqual([
      { start: 30, end: null, reason: "All transcription providers failed." },
    ]);
  });

  it("updates the existing draft row instead of inserting when noteId is given", async () => {
    const supabase = mockSupabase({ draftUpdateRow: { id: "note-draft-1" } });

    const result = await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello world",
      blocks: [],
      finalizedNote: baseFinalizedNote(),
      noteId: "note-draft-1",
    });

    expect(result.noteId).toBe("note-draft-1");
    expect(supabase.draftUpdates).toEqual([
      {
        title: "Lecture on tides",
        duration_seconds: null,
        audio_url: null,
      },
    ]);
    expect(
      supabase.insertedBlocks.every(
        (b) => (b as { note_id: string }).note_id === "note-draft-1",
      ),
    ).toBe(true);
  });

  it("clears prior blocks/tags before re-inserting when updating an existing note", async () => {
    const supabase = mockSupabase({ draftUpdateRow: { id: "note-draft-1" } });

    await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello world",
      blocks: [],
      finalizedNote: baseFinalizedNote(),
      noteId: "note-draft-1",
    });

    // The whole point: a retry that re-runs saveFinalizedNote for the same
    // noteId must not stack a second copy of blocks/tags on top of ones a
    // prior (partially-successful) call already inserted.
    expect(supabase.deletedBlocksFor).toEqual([["note_id", "note-draft-1"]]);
    expect(supabase.deletedTagsFor).toEqual([["note_id", "note-draft-1"]]);
  });

  it("does not attempt to clear blocks/tags on a fresh insert (nothing to clear)", async () => {
    const supabase = mockSupabase();

    await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello world",
      blocks: [],
      finalizedNote: baseFinalizedNote(),
    });

    expect(supabase.deletedBlocksFor).toHaveLength(0);
    expect(supabase.deletedTagsFor).toHaveLength(0);
  });

  it("throws SaveNoteError when the draft update fails", async () => {
    const supabase = mockSupabase({ draftUpdateError: { message: "not found" } });

    await expect(
      saveFinalizedNote(supabase as never, {
        userId: "user-1",
        transcript: "hello",
        blocks: [],
        finalizedNote: baseFinalizedNote(),
        noteId: "missing-note",
      }),
    ).rejects.toBeInstanceOf(SaveNoteError);
  });
});
