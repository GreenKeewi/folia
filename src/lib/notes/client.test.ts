import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  requestArchiveNote,
  requestCreateDraftNote,
  requestDeleteNote,
  requestSaveNote,
  requestUnarchiveNote,
  requestUpdateBlock,
  requestUpdateTitle,
} from "./client";
import type { FinalizedNote } from "@/lib/finalize/types";

function baseFinalizedNote(): FinalizedNote {
  return {
    title: "Title",
    summary: "Summary",
    tags: [],
    subject: null,
    todos: [],
    educational: { isEducational: false, score: 0, signals: [], counterSignals: [] },
    studyGuide: null,
    flashcards: null,
    errors: [],
  };
}

function jsonResponse(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body } as Response;
}

function emptyResponse(ok = true, status = 200) {
  return { ok, status, json: async () => null } as Response;
}

describe("requestSaveNote", () => {
  beforeEach(() => vi.restoreAllMocks());

  const input = {
    transcript: "hello",
    blocks: [],
    finalizedNote: baseFinalizedNote(),
  };

  it("posts to /api/notes and returns noteId + warnings", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ noteId: "note-1", warnings: ["oops"] })),
    );

    const result = await requestSaveNote(input);

    expect(result).toEqual({ noteId: "note-1", warnings: ["oops"] });
    expect(fetch).toHaveBeenCalledWith(
      "/api/notes",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("defaults warnings to an empty array when omitted", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ noteId: "note-1" })),
    );

    const result = await requestSaveNote(input);

    expect(result.warnings).toEqual([]);
  });

  it("throws a connection error when fetch rejects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );

    await expect(requestSaveNote(input)).rejects.toThrow(
      "We couldn't reach Folia to save this note. Check your connection and try again.",
    );
  });

  it("throws the server error message on failure response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "invalid payload" }, false, 400)),
    );

    await expect(requestSaveNote(input)).rejects.toThrow("invalid payload");
  });

  it("throws the generic error when ok body has no noteId", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({})),
    );

    await expect(requestSaveNote(input)).rejects.toThrow(
      "We couldn't save this note. Your transcript is still on screen — try again.",
    );
  });
});

describe("requestCreateDraftNote", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("posts to /api/notes/draft and returns the noteId", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ noteId: "draft-1" })),
    );

    const result = await requestCreateDraftNote();

    expect(result).toEqual({ noteId: "draft-1" });
    expect(fetch).toHaveBeenCalledWith("/api/notes/draft", { method: "POST" });
  });

  it("throws a connection error when fetch rejects", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );

    await expect(requestCreateDraftNote()).rejects.toThrow(
      "We couldn't reach Folia to start this note. Check your connection and try again.",
    );
  });

  it("throws the server error message on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "limit reached" }, false, 403)),
    );

    await expect(requestCreateDraftNote()).rejects.toThrow("limit reached");
  });

  it("throws the generic error when ok body has no noteId", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({})),
    );

    await expect(requestCreateDraftNote()).rejects.toThrow(
      "We couldn't start a new note. Please try again.",
    );
  });
});

describe("requestUpdateTitle", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("PATCHes the note with the new title", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse()));

    await requestUpdateTitle("note-1", "New Title");

    expect(fetch).toHaveBeenCalledWith(
      "/api/notes/note-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ title: "New Title" }),
      }),
    );
  });

  it("throws the server error message on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "not found" }, false, 404)),
    );

    await expect(requestUpdateTitle("note-1", "x")).rejects.toThrow("not found");
  });

  it("throws the generic error when the failure body has no error field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => emptyResponse(false, 500)),
    );

    await expect(requestUpdateTitle("note-1", "x")).rejects.toThrow(
      "We couldn't save that change. Please try again.",
    );
  });
});

describe("requestDeleteNote", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("DELETEs the note", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse()));

    await requestDeleteNote("note-1");

    expect(fetch).toHaveBeenCalledWith("/api/notes/note-1", { method: "DELETE" });
  });

  it("throws the generic delete error when the failure body has no error field", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse(false, 500)));

    await expect(requestDeleteNote("note-1")).rejects.toThrow(
      "We couldn't delete that note. Please try again.",
    );
  });

  it("throws the server error message when present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "locked" }, false, 423)),
    );

    await expect(requestDeleteNote("note-1")).rejects.toThrow("locked");
  });
});

describe("requestArchiveNote / requestUnarchiveNote", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("POSTs to the archive endpoint", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse()));

    await requestArchiveNote("note-1");

    expect(fetch).toHaveBeenCalledWith("/api/notes/note-1/archive", {
      method: "POST",
    });
  });

  it("throws the generic archive error on failure without a message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse(false, 500)));

    await expect(requestArchiveNote("note-1")).rejects.toThrow(
      "We couldn't archive that note. Please try again.",
    );
  });

  it("DELETEs the archive endpoint to restore", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse()));

    await requestUnarchiveNote("note-1");

    expect(fetch).toHaveBeenCalledWith("/api/notes/note-1/archive", {
      method: "DELETE",
    });
  });

  it("throws the generic restore error on failure without a message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse(false, 500)));

    await expect(requestUnarchiveNote("note-1")).rejects.toThrow(
      "We couldn't restore that note. Please try again.",
    );
  });

  it("throws the server error message when archiving fails with one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "already archived" }, false, 409)),
    );

    await expect(requestArchiveNote("note-1")).rejects.toThrow("already archived");
  });
});

describe("requestUpdateBlock", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("PATCHes the block with the new content", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse()));

    await requestUpdateBlock("note-1", "block-1", { text: "updated" });

    expect(fetch).toHaveBeenCalledWith(
      "/api/notes/note-1/blocks/block-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ content: { text: "updated" } }),
      }),
    );
  });

  it("throws the server error message on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "conflict" }, false, 409)),
    );

    await expect(
      requestUpdateBlock("note-1", "block-1", {}),
    ).rejects.toThrow("conflict");
  });

  it("throws the generic update error on failure without a message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => emptyResponse(false, 500)));

    await expect(requestUpdateBlock("note-1", "block-1", {})).rejects.toThrow(
      "We couldn't save that change. Please try again.",
    );
  });
});
