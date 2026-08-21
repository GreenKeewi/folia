import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

const updateNoteBlockContent = vi.fn();

vi.mock("@/lib/notes/queries", () => ({
  updateNoteBlockContent: (...args: unknown[]) => updateNoteBlockContent(...args),
}));

import { PATCH } from "./route";

const NOTE_ID = "note-1";
const BLOCK_ID = "block-1";

function patchRequest(raw: string | undefined) {
  return new Request(`http://localhost/api/notes/${NOTE_ID}/blocks/${BLOCK_ID}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: raw,
  });
}

function params() {
  return { params: Promise.resolve({ noteId: NOTE_ID, blockId: BLOCK_ID }) };
}

describe("PATCH /api/notes/[noteId]/blocks/[blockId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates the block content for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    updateNoteBlockContent.mockResolvedValue(undefined);

    const response = await PATCH(
      patchRequest(JSON.stringify({ content: { text: "hello" } })),
      params(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(updateNoteBlockContent).toHaveBeenCalledWith(
      { client: true },
      BLOCK_ID,
      { text: "hello" },
    );
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await PATCH(
      patchRequest(JSON.stringify({ content: {} })),
      params(),
    );

    expect(response.status).toBe(401);
    expect(updateNoteBlockContent).not.toHaveBeenCalled();
  });

  it("returns 400 for a malformed JSON body", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await PATCH(patchRequest("not json"), params());

    expect(response.status).toBe(400);
  });

  it.each([
    ["a missing content field", {}],
    ["a null content field", { content: null }],
    ["a non-object content field", { content: "nope" }],
  ])("returns 400 for %s", async (_label, body) => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    const response = await PATCH(patchRequest(JSON.stringify(body)), params());

    expect(response.status).toBe(400);
    expect(updateNoteBlockContent).not.toHaveBeenCalled();
  });

  it("returns 500 without leaking internals when the update fails", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    updateNoteBlockContent.mockRejectedValue(new Error("connection refused"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await PATCH(
        patchRequest(JSON.stringify({ content: { text: "hi" } })),
        params(),
      );

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(JSON.stringify(body)).not.toContain("connection refused");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
