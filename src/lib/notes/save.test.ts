import { describe, expect, it, vi } from "vitest";
import { saveFinalizedNote, SaveNoteError } from "./save";
import type { FinalizedNote } from "@/lib/finalize/types";

function baseFinalizedNote(overrides: Partial<FinalizedNote> = {}): FinalizedNote {
  return {
    title: "Lecture on tides",
    summary: "The moon pulls the ocean.",
    tags: ["oceanography", "physics"],
    todos: [{ text: "Read chapter 4", done: false, mergedFrom: ["raw-1"] }],
    educational: { isEducational: true, score: 1, signals: [], counterSignals: [] },
    studyGuide: {
      sections: [{ heading: "Key concepts", points: ["Tides follow the moon."] }],
    },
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
}: {
  noteError?: { message: string };
  blocksError?: { message: string };
  tagsError?: { message: string };
} = {}) {
  const insertedBlocks: unknown[] = [];
  const insertedTags: unknown[] = [];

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
      };
    }
    if (table === "note_blocks") {
      return {
        insert: async (rows: unknown[]) => {
          insertedBlocks.push(...rows);
          return blocksError ? { error: blocksError } : { error: null };
        },
      };
    }
    if (table === "tags") {
      return {
        insert: async (rows: unknown[]) => {
          insertedTags.push(...rows);
          return tagsError ? { error: tagsError } : { error: null };
        },
      };
    }
    throw new Error(`Unexpected table ${table}`);
  });

  return { from, insertedBlocks, insertedTags };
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
    expect(types).toEqual([
      "transcript",
      "summary",
      "todo",
      "formula",
      "summary",
      "flashcard",
    ]);

    const orders = supabase.insertedBlocks.map((b) => (b as { order: number }).order);
    expect(orders).toEqual([0, 1, 2, 3, 4, 5]);

    const studyGuideBlock = supabase.insertedBlocks[4] as {
      type: string;
      content: { heading?: string; sections?: unknown };
    };
    expect(studyGuideBlock.content.heading).toBe("Study guide");
    expect(studyGuideBlock.content.sections).toEqual([
      { heading: "Key concepts", points: ["Tides follow the moon."] },
    ]);

    expect(supabase.insertedTags).toEqual([
      { note_id: "note-1", label: "oceanography" },
      { note_id: "note-1", label: "physics" },
    ]);
  });

  it("omits the study guide block when there is no study guide", async () => {
    const supabase = mockSupabase();

    await saveFinalizedNote(supabase as never, {
      userId: "user-1",
      transcript: "hello world",
      blocks: [],
      finalizedNote: baseFinalizedNote({ studyGuide: null, flashcards: null }),
    });

    const types = supabase.insertedBlocks.map((b) => (b as { type: string }).type);
    expect(types).not.toContain("flashcard");
    expect(types.filter((t) => t === "summary")).toHaveLength(1);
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
        studyGuide: null,
        summary: null,
      }),
    });

    expect(result.noteId).toBe("note-1");
    expect(result.warnings).toHaveLength(0);
    expect(supabase.insertedTags).toHaveLength(0);
    const types = supabase.insertedBlocks.map((b) => (b as { type: string }).type);
    expect(types).toEqual(["transcript"]);
  });
});
