import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

const createDraftNote = vi.fn();

vi.mock("@/lib/notes/queries", () => ({
  createDraftNote: (...args: unknown[]) => createDraftNote(...args),
}));

import { POST } from "./route";

describe("POST /api/notes/draft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates a draft note and returns its id for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    createDraftNote.mockResolvedValue({ id: "note-draft-1" });

    const response = await POST();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ noteId: "note-draft-1" });
    expect(createDraftNote).toHaveBeenCalledWith({ client: true }, "user-1");
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST();

    expect(response.status).toBe(401);
    expect(createDraftNote).not.toHaveBeenCalled();
  });

  it("returns 500 without leaking internals when creation fails", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({});
    createDraftNote.mockRejectedValue(new Error("connection refused"));
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    try {
      const response = await POST();

      expect(response.status).toBe(500);
      const body = await response.json();
      expect(JSON.stringify(body)).not.toContain("connection refused");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
