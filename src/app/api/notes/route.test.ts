import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

const saveFinalizedNote = vi.fn();

const { SaveNoteError } = vi.hoisted(() => ({
  SaveNoteError: class SaveNoteError extends Error {},
}));

vi.mock("@/lib/notes/save", () => ({
  saveFinalizedNote: (...args: unknown[]) => saveFinalizedNote(...args),
  SaveNoteError,
}));

import { POST } from "./route";

const FINALIZED_NOTE = { todos: [] };

function postRequest(raw: string | undefined) {
  return new Request("http://localhost/api/notes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw,
  });
}

describe("POST /api/notes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves a finalized note for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1" });

    const response = await POST(
      postRequest(
        JSON.stringify({
          transcript: "hello world",
          finalizedNote: FINALIZED_NOTE,
        }),
      ),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ noteId: "note-1" });
    expect(saveFinalizedNote).toHaveBeenCalledWith(
      { client: true },
      expect.objectContaining({
        userId: "user-1",
        transcript: "hello world",
        finalizedNote: FINALIZED_NOTE,
        blocks: [],
        audioUrl: null,
        folderId: null,
      }),
    );
  });

  it("passes through optional fields when present and well-typed", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1" });

    await POST(
      postRequest(
        JSON.stringify({
          transcript: "hello",
          finalizedNote: FINALIZED_NOTE,
          blocks: [{ id: "b1", kind: "latex" }],
          lostSegments: [{ start: 0, end: 5, reason: "silence" }],
          durationSeconds: 42,
          audioUrl: "https://example.com/audio.webm",
          folderId: "folder-1",
          noteId: "note-existing",
        }),
      ),
    );

    expect(saveFinalizedNote).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        blocks: [{ id: "b1", kind: "latex" }],
        lostSegments: [{ start: 0, end: 5, reason: "silence" }],
        durationSeconds: 42,
        audioUrl: "https://example.com/audio.webm",
        folderId: "folder-1",
        noteId: "note-existing",
      }),
    );
  });

  it("ignores a malformed lostSegments array instead of failing", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    saveFinalizedNote.mockResolvedValue({ noteId: "note-1" });

    await POST(
      postRequest(
        JSON.stringify({
          transcript: "hello",
          finalizedNote: FINALIZED_NOTE,
          lostSegments: [{ start: "not a number" }],
        }),
      ),
    );

    expect(saveFinalizedNote).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ lostSegments: undefined }),
    );
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST(
      postRequest(
        JSON.stringify({ transcript: "hi", finalizedNote: FINALIZED_NOTE }),
      ),
    );

    expect(response.status).toBe(401);
    expect(saveFinalizedNote).not.toHaveBeenCalled();
  });

  it("returns 400 for a malformed JSON body", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(postRequest("not json"));

    expect(response.status).toBe(400);
  });

  it("returns 400 for a null body", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(postRequest("null"));

    expect(response.status).toBe(400);
  });

  it.each([
    ["a missing transcript", { finalizedNote: FINALIZED_NOTE }],
    ["a non-string transcript", { transcript: 42, finalizedNote: FINALIZED_NOTE }],
    ["a missing finalizedNote", { transcript: "hi" }],
    ["a finalizedNote without todos", { transcript: "hi", finalizedNote: {} }],
  ])("returns 400 for %s", async (_label, body) => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await POST(postRequest(JSON.stringify(body)));

    expect(response.status).toBe(400);
    expect(saveFinalizedNote).not.toHaveBeenCalled();
  });

  it("returns the SaveNoteError message when saving raises one", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    saveFinalizedNote.mockRejectedValue(new SaveNoteError("That note was already saved."));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await POST(
        postRequest(
          JSON.stringify({ transcript: "hi", finalizedNote: FINALIZED_NOTE }),
        ),
      );

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: "That note was already saved.",
      });
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("returns a generic 500 without leaking internals for unexpected errors", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    saveFinalizedNote.mockRejectedValue(new Error("connection refused"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await POST(
        postRequest(
          JSON.stringify({ transcript: "hi", finalizedNote: FINALIZED_NOTE }),
        ),
      );

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(JSON.stringify(body)).not.toContain("connection refused");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
