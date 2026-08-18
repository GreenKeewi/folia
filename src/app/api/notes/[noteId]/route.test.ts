import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

const deleteNote = vi.fn();
const updateNoteTitle = vi.fn();

vi.mock("@/lib/notes/queries", () => ({
  deleteNote: (...args: unknown[]) => deleteNote(...args),
  updateNoteTitle: (...args: unknown[]) => updateNoteTitle(...args),
}));

import { DELETE, PATCH } from "./route";

const NOTE_ID = "11111111-1111-1111-1111-111111111111";

function noteRequest(method: string, body?: string) {
  return new Request(`http://localhost/api/notes/${NOTE_ID}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body,
  });
}

describe("DELETE /api/notes/[noteId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deletes the note for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    deleteNote.mockResolvedValue(undefined);

    const response = await DELETE(noteRequest("DELETE"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(deleteNote).toHaveBeenCalledWith({ client: true }, NOTE_ID);
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await DELETE(noteRequest("DELETE"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(401);
    expect(deleteNote).not.toHaveBeenCalled();
  });

  it("returns 500 without leaking internals when the delete fails", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    deleteNote.mockRejectedValue(new Error("connection refused"));
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    try {
      const response = await DELETE(noteRequest("DELETE"), {
        params: Promise.resolve({ noteId: NOTE_ID }),
      });

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body.error).toBe("We couldn't delete that note. Please try again.");
      expect(JSON.stringify(body)).not.toContain("connection refused");
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe("PATCH /api/notes/[noteId] (regression guard)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("still updates the title for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    updateNoteTitle.mockResolvedValue(undefined);

    const response = await PATCH(
      noteRequest("PATCH", JSON.stringify({ title: "New title" })),
      { params: Promise.resolve({ noteId: NOTE_ID }) },
    );

    expect(response.status).toBe(200);
    expect(updateNoteTitle).toHaveBeenCalledWith(
      { client: true },
      NOTE_ID,
      "New title",
    );
  });
});
