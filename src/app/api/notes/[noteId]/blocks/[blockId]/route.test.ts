import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: async () => ({}),
}));

const updateNoteBlockContent = vi.fn();
vi.mock("@/lib/notes/queries", () => ({
  updateNoteBlockContent: (...args: unknown[]) => updateNoteBlockContent(...args),
}));

const clearCachedSummaries = vi.fn();
vi.mock("@/lib/notes/summaries", () => ({
  clearCachedSummaries: (...args: unknown[]) => clearCachedSummaries(...args),
}));

import { PATCH } from "./route";

function patchRequest(body: unknown) {
  return new Request("http://localhost/api/notes/note-1/blocks/block-1", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/notes/[noteId]/blocks/[blockId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    updateNoteBlockContent.mockResolvedValue(undefined);
    clearCachedSummaries.mockResolvedValue(undefined);
  });

  it("saves the block content and invalidates cached summaries so a stale one is never served after an edit", async () => {
    const response = await PATCH(patchRequest({ content: { text: "edited" } }), {
      params: Promise.resolve({ noteId: "note-1", blockId: "block-1" }),
    });

    expect(response.status).toBe(200);
    expect(updateNoteBlockContent).toHaveBeenCalledWith(
      expect.anything(),
      "block-1",
      { text: "edited" },
    );
    expect(clearCachedSummaries).toHaveBeenCalledWith(expect.anything(), "note-1");
  });

  it("still saves the block content even if invalidating the summary cache fails", async () => {
    clearCachedSummaries.mockRejectedValue(new Error("db down"));

    const response = await PATCH(patchRequest({ content: { text: "edited" } }), {
      params: Promise.resolve({ noteId: "note-1", blockId: "block-1" }),
    });

    expect(response.status).toBe(200);
    expect(updateNoteBlockContent).toHaveBeenCalled();
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await PATCH(patchRequest({ content: {} }), {
      params: Promise.resolve({ noteId: "note-1", blockId: "block-1" }),
    });

    expect(response.status).toBe(401);
    expect(updateNoteBlockContent).not.toHaveBeenCalled();
  });

  it("returns 400 for a body with no content object", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await PATCH(patchRequest({}), {
      params: Promise.resolve({ noteId: "note-1", blockId: "block-1" }),
    });

    expect(response.status).toBe(400);
    expect(updateNoteBlockContent).not.toHaveBeenCalled();
  });
});
