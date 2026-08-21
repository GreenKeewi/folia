import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createDraftNote,
  createFolder,
  createProcessingNote,
  deleteNote,
  getNote,
  listFolders,
  listNotes,
  listSubjectLabels,
  markNoteOpened,
  updateNoteBlockContent,
} from "./queries";

type Call = [string, unknown[]];
type Result = { data: unknown; error: unknown };

interface Builder {
  calls: Call[];
  [method: string]: unknown;
}

const CHAINED = [
  "select",
  "eq",
  "in",
  "order",
  "insert",
  "update",
  "delete",
  "textSearch",
  "gte",
  "lte",
  "is",
  "not",
];
const TERMINAL = ["single", "maybeSingle"];

/**
 * A chainable PostgREST builder stub. Every chained method records its args and
 * returns the stub; awaiting it (or a terminal method) yields `results` in
 * order, so one table can answer several queries in a single test.
 */
function builder(...results: Result[]): Builder {
  const queue = [...results];
  const next = () => (queue.length > 1 ? queue.shift()! : queue[0]);
  const calls: Call[] = [];

  const stub: Builder = {
    calls,
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve(next()).then(resolve),
  };

  for (const method of CHAINED) {
    stub[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return stub;
    };
  }
  for (const method of TERMINAL) {
    stub[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return Promise.resolve(next());
    };
  }

  return stub;
}

function callsTo(stub: Builder, method: string): unknown[][] {
  return stub.calls.filter(([name]) => name === method).map(([, args]) => args);
}

function client(
  tables: Record<string, Builder>,
  storage?: unknown,
): SupabaseClient {
  return {
    from: vi.fn((name: string) => tables[name]),
    ...(storage ? { storage } : {}),
  } as unknown as SupabaseClient;
}

const ok = (data: unknown): Result => ({ data, error: null });

const summaryRow = {
  id: "note-1",
  title: "Photosynthesis",
  created_at: "2026-08-01T10:00:00Z",
  duration_seconds: 620,
  folder_id: "folder-1",
};

const summaryBlock = {
  note_id: "note-1",
  id: "b1",
  type: "summary",
  content: { text: "Light becomes chemical energy." },
  order: 0,
  timestamp_start: null,
  timestamp_end: null,
};

const transcriptBlock = {
  note_id: "note-1",
  id: "b2",
  type: "transcript",
  content: { text: "Chlorophyll absorbs light." },
  order: 1,
  timestamp_start: "0",
  timestamp_end: "4.5",
};

describe("listNotes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns notes newest first with a summary snippet", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([summaryBlock, transcriptBlock]));

    const result = await listNotes(client({ notes, note_blocks: blocks }));

    expect(callsTo(notes, "order")).toEqual([
      ["created_at", { ascending: false }],
    ]);
    expect(result).toEqual([
      {
        id: "note-1",
        title: "Photosynthesis",
        snippet: "Light becomes chemical energy.",
        createdAt: "2026-08-01T10:00:00Z",
        durationSeconds: 620,
        folderId: "folder-1",
      },
    ]);
  });

  it("falls back to the transcript when a note has no summary block", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([transcriptBlock]));

    const [note] = await listNotes(client({ notes, note_blocks: blocks }));

    expect(note.snippet).toBe("Chlorophyll absorbs light.");
  });

  it("filters by folder when one is selected", async () => {
    const notes = builder(ok([]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      folderId: "folder-1",
    });

    expect(callsTo(notes, "eq")).toEqual([["folder_id", "folder-1"]]);
  });

  it("filters to a subject when one is selected", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      subjectId: "subject-1",
    });

    expect(callsTo(notes, "eq")).toContainEqual(["subject_id", "subject-1"]);
  });

  it("filters to notes edited in the last 7 days when recentlyEdited is set", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      recentlyEdited: true,
    });

    expect(callsTo(notes, "gte")[0][0]).toBe("updated_at");
  });

  it("filters to unopened notes when unreadOnly is set", async () => {
    const notes = builder(ok([summaryRow]));
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      unreadOnly: true,
    });

    expect(callsTo(notes, "is")).toContainEqual(["opened_at", null]);
  });

  it("buckets notes by duration terciles computed over the user's full note set", async () => {
    // Durations: 10, 20, 30, 40, 50, 60 seconds. Linear-interpolation
    // percentile at p=1/3 over 6 sorted values: index = (1/3)*(6-1) =
    // 1.667 -> between the 20 and 30 entries -> 20 + 0.667*(30-20) = 26.667.
    const notes = builder(
      ok([
        { duration_seconds: 10 },
        { duration_seconds: 20 },
        { duration_seconds: 30 },
        { duration_seconds: 40 },
        { duration_seconds: 50 },
        { duration_seconds: 60 },
      ]),
      ok([summaryRow]),
    );
    const blocks = builder(ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      durationBucket: "short",
    });

    // First query reads all durations to compute bucket bounds, second
    // query applies the resulting lte() bound.
    const lteCalls = callsTo(notes, "lte");
    expect(lteCalls).toHaveLength(1);
    expect(lteCalls[0][0]).toBe("duration_seconds");
    expect(lteCalls[0][1]).toBeCloseTo(26.667, 2);
  });

  it("searches titles and transcripts, then loads the union of the matches", async () => {
    // First result answers the title search, second the notes list.
    const notes = builder(ok([{ id: "note-1" }]), ok([summaryRow]));
    const blocks = builder(ok([{ note_id: "note-2" }]), ok([summaryBlock]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      search: "chlorophyll light",
    });

    expect(callsTo(notes, "textSearch")).toEqual([
      ["title_search", "chlorophyll & light", { config: "english" }],
    ]);
    expect(callsTo(blocks, "textSearch")).toEqual([
      ["content->>text", "chlorophyll & light", { config: "english" }],
    ]);
    expect(callsTo(notes, "in")).toEqual([["id", ["note-1", "note-2"]]]);
  });

  it("strips tsquery punctuation so a stray operator cannot break the search", async () => {
    const notes = builder(ok([]), ok([]));
    const blocks = builder(ok([]), ok([]));

    await listNotes(client({ notes, note_blocks: blocks }), {
      search: "photo! & :*synthesis",
    });

    expect(callsTo(notes, "textSearch")[0][1]).toBe("photo & synthesis");
  });

  it("returns nothing, without listing notes, when the search matches none", async () => {
    const notes = builder(ok([]));
    const blocks = builder(ok([]));

    await expect(
      listNotes(client({ notes, note_blocks: blocks }), { search: "quantum" }),
    ).resolves.toEqual([]);
    expect(callsTo(notes, "order")).toEqual([]);
  });

  it("surfaces a query failure instead of showing an empty gallery", async () => {
    const notes = builder({ data: null, error: { message: "boom" } });
    const blocks = builder(ok([]));

    await expect(listNotes(client({ notes, note_blocks: blocks }))).rejects.toThrow(
      "boom",
    );
  });
});

describe("getNote", () => {
  it("returns the note with ordered blocks and numeric timestamps", async () => {
    const notes = builder(
      ok({
        id: "note-1",
        title: "Photosynthesis",
        created_at: "2026-08-01T10:00:00Z",
        updated_at: "2026-08-02T10:00:00Z",
        duration_seconds: 620,
        audio_url: null,
        folder_id: "folder-1",
      }),
    );
    const blocks = builder(ok([summaryBlock, transcriptBlock]));

    const detail = await getNote(
      client({ notes, note_blocks: blocks }),
      "note-1",
    );

    expect(callsTo(blocks, "order")).toEqual([["order", { ascending: true }]]);
    expect(detail?.blocks.map((block) => block.id)).toEqual(["b1", "b2"]);
    expect(detail?.blocks[1]).toMatchObject({
      timestampStart: 0,
      timestampEnd: 4.5,
    });
  });

  it("returns null when the note is not visible to this user", async () => {
    const notes = builder(ok(null));
    const blocks = builder(ok([]));

    await expect(
      getNote(client({ notes, note_blocks: blocks }), "note-9"),
    ).resolves.toBeNull();
  });
});

describe("folders", () => {
  it("lists folders alphabetically", async () => {
    const folders = builder(
      ok([
        {
          id: "folder-1",
          name: "Biology",
          color: null,
          created_at: "2026-08-01T10:00:00Z",
        },
      ]),
    );

    await expect(listFolders(client({ folders }))).resolves.toEqual([
      {
        id: "folder-1",
        name: "Biology",
        color: null,
        createdAt: "2026-08-01T10:00:00Z",
      },
    ]);
    expect(callsTo(folders, "order")).toEqual([["name", { ascending: true }]]);
  });

  it("creates a folder owned by the signed-in user", async () => {
    const folders = builder(
      ok({
        id: "folder-2",
        name: "Physics",
        color: null,
        created_at: "2026-08-03T10:00:00Z",
      }),
    );

    const folder = await createFolder(client({ folders }), {
      userId: "user-1",
      name: "Physics",
    });

    expect(folder.name).toBe("Physics");
    expect(callsTo(folders, "insert")).toEqual([
      [{ user_id: "user-1", name: "Physics", color: null }],
    ]);
  });
});

describe("listSubjectLabels", () => {
  it("returns subjects with their ids, ordered by the server-side sort", async () => {
    const subjects = builder(
      ok([
        { id: "s-1", label: "Calculus" },
        { id: "s-2", label: "History" },
      ]),
    );

    await expect(listSubjectLabels(client({ subjects }))).resolves.toEqual([
      { id: "s-1", label: "Calculus" },
      { id: "s-2", label: "History" },
    ]);
    expect(callsTo(subjects, "order")).toEqual([["label", { ascending: true }]]);
  });

  it("surfaces a query failure", async () => {
    const subjects = builder({ data: null, error: { message: "boom" } });

    await expect(listSubjectLabels(client({ subjects }))).rejects.toThrow("boom");
  });
});

describe("markNoteOpened", () => {
  it("sets opened_at when the note has not been opened yet, and reports it as a first view", async () => {
    const notes = builder(ok({ opened_at: null }), ok({}));

    const result = await markNoteOpened(client({ notes }), "note-1");

    expect(callsTo(notes, "update")).toHaveLength(1);
    expect(callsTo(notes, "update")[0][0]).toHaveProperty("opened_at");
    expect(result).toEqual({ alreadyOpened: false });
  });

  it("does nothing and reports it as a repeat view when the note was already opened", async () => {
    const notes = builder(ok({ opened_at: "2026-08-01T00:00:00Z" }));

    const result = await markNoteOpened(client({ notes }), "note-1");

    expect(callsTo(notes, "update")).toHaveLength(0);
    expect(result).toEqual({ alreadyOpened: true });
  });
});

describe("updateNoteBlockContent", () => {
  it("writes the new content for that block", async () => {
    const blocks = builder(ok(null));

    await updateNoteBlockContent(client({ note_blocks: blocks }), "b1", {
      text: "Edited.",
    });

    expect(callsTo(blocks, "update")).toEqual([[{ content: { text: "Edited." } }]]);
    expect(callsTo(blocks, "eq")).toEqual([["id", "b1"]]);
  });

  it("throws rather than pretending the edit stuck", async () => {
    const blocks = builder({ data: null, error: { message: "boom" } });

    await expect(
      updateNoteBlockContent(client({ note_blocks: blocks }), "b1", {}),
    ).rejects.toThrow("boom");
  });
});

describe("deleteNote", () => {
  const AUDIO_ROW = ok({ audio_url: "user-1/abc.webm" });

  function storageStub(removeResult: { data: unknown; error: unknown }) {
    const remove = vi.fn(async () => removeResult);
    return {
      remove,
      from: vi.fn(() => ({ remove })),
    };
  }

  it("reads the audio path, deletes the row, then removes the object", async () => {
    const notes = builder(AUDIO_ROW, ok(null));
    const storage = storageStub(ok(null));

    await deleteNote(client({ notes }, storage), "note-1");

    // Path read BEFORE the delete — after it the row (and its path) is gone.
    const selectCalls = callsTo(notes, "select");
    const deleteCalls = notes.calls.map(([name]) => name);
    expect(deleteCalls.indexOf("delete")).toBeGreaterThan(
      deleteCalls.indexOf("select"),
    );
    expect(selectCalls).toEqual([["audio_url"]]);
    expect(callsTo(notes, "delete")).toEqual([[]]);
    expect(callsTo(notes, "eq")).toContainEqual(["id", "note-1"]);
    expect(storage.from).toHaveBeenCalledWith("note-audio");
    expect(storage.remove).toHaveBeenCalledWith(["user-1/abc.webm"]);
  });

  it("deletes fine when the note has no audio", async () => {
    const notes = builder(ok({ audio_url: null }), ok(null));
    const storage = storageStub(ok(null));

    await deleteNote(client({ notes }, storage), "note-1");

    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("leaves legacy full-URL audio rows alone (nothing in storage to remove)", async () => {
    const notes = builder(
      ok({ audio_url: "https://supabase.co/storage/v1/signed" }),
      ok(null),
    );
    const storage = storageStub(ok(null));

    await deleteNote(client({ notes }, storage), "note-1");

    expect(storage.remove).not.toHaveBeenCalled();
  });

  it("still succeeds when storage cleanup fails — the row is already gone", async () => {
    const notes = builder(AUDIO_ROW, ok(null));
    const storage = storageStub({ data: null, error: { message: "glitch" } });
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    try {
      await expect(
        deleteNote(client({ notes }, storage), "note-1"),
      ).resolves.toBeUndefined();
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("throws when the row delete itself fails", async () => {
    const notes = builder(AUDIO_ROW, { data: null, error: { message: "rls" } });
    const storage = storageStub(ok(null));

    await expect(
      deleteNote(client({ notes }, storage), "note-1"),
    ).rejects.toThrow("rls");
    expect(storage.remove).not.toHaveBeenCalled();
  });
});

describe("createDraftNote", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("inserts a minimal empty note row and returns its id", async () => {
    const notes = builder(ok({ id: "note-draft-1" }));

    const result = await createDraftNote(client({ notes }), "user-1");

    expect(result).toEqual({ id: "note-draft-1" });
    expect(callsTo(notes, "insert")).toEqual([
      [
        {
          user_id: "user-1",
          title: null,
          duration_seconds: null,
          audio_url: null,
          folder_id: null,
        },
      ],
    ]);
  });

  it("throws when the insert fails", async () => {
    const notes = builder({ data: null, error: { message: "db down" } });

    await expect(
      createDraftNote(client({ notes }), "user-1"),
    ).rejects.toThrow("db down");
  });
});

describe("createProcessingNote", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("inserts a processing note with the given placeholder title", async () => {
    const notes = builder(ok({ id: "note-upload-1" }));

    const result = await createProcessingNote(client({ notes }), "user-1", "Lecture 4");

    expect(result).toEqual({ id: "note-upload-1" });
    expect(callsTo(notes, "insert")).toEqual([
      [
        {
          user_id: "user-1",
          title: "Lecture 4",
          duration_seconds: null,
          audio_url: null,
          folder_id: null,
          status: "processing",
        },
      ],
    ]);
  });

  it("defaults the placeholder title to null when none is given", async () => {
    const notes = builder(ok({ id: "note-upload-2" }));

    await createProcessingNote(client({ notes }), "user-1");

    expect(callsTo(notes, "insert")[0][0]).toHaveProperty("title", null);
  });

  it("stores the client-measured duration when given", async () => {
    const notes = builder(ok({ id: "note-upload-3" }));

    await createProcessingNote(client({ notes }), "user-1", "Lecture 4", 961);

    expect(callsTo(notes, "insert")[0][0]).toHaveProperty("duration_seconds", 961);
  });
});
