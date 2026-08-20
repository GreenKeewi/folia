import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

const archiveNote = vi.fn();
const unarchiveNote = vi.fn();

vi.mock("@/lib/notes/queries", () => ({
  archiveNote: (...args: unknown[]) => archiveNote(...args),
  unarchiveNote: (...args: unknown[]) => unarchiveNote(...args),
}));

const getUserSettings = vi.fn();

vi.mock("@/lib/settings/queries", () => ({
  getUserSettings: (...args: unknown[]) => getUserSettings(...args),
}));

import { DELETE, POST } from "./route";

const NOTE_ID = "11111111-1111-1111-1111-111111111111";

function noteRequest(method: string) {
  return new Request(`http://localhost/api/notes/${NOTE_ID}/archive`, { method });
}

describe("POST /api/notes/[noteId]/archive", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("archives the note using the user's retention setting", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    getUserSettings.mockResolvedValue({ archiveRetentionDays: 30 });
    archiveNote.mockResolvedValue(undefined);

    const response = await POST(noteRequest("POST"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(getUserSettings).toHaveBeenCalledWith({ client: true }, "user-1");
    expect(archiveNote).toHaveBeenCalledWith({ client: true }, NOTE_ID, 30);
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await POST(noteRequest("POST"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(401);
    expect(archiveNote).not.toHaveBeenCalled();
  });

  it("returns 500 when archiving fails", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    getUserSettings.mockResolvedValue({ archiveRetentionDays: 30 });
    archiveNote.mockRejectedValue(new Error("boom"));

    const response = await POST(noteRequest("POST"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(500);
  });
});

describe("DELETE /api/notes/[noteId]/archive", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("restores an archived note", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    unarchiveNote.mockResolvedValue(undefined);

    const response = await DELETE(noteRequest("DELETE"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(unarchiveNote).toHaveBeenCalledWith({ client: true }, NOTE_ID);
  });

  it("returns 401 without a session", async () => {
    getCurrentUser.mockResolvedValue(null);

    const response = await DELETE(noteRequest("DELETE"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(401);
    expect(unarchiveNote).not.toHaveBeenCalled();
  });

  it("returns 500 when restoring fails", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    unarchiveNote.mockRejectedValue(new Error("boom"));

    const response = await DELETE(noteRequest("DELETE"), {
      params: Promise.resolve({ noteId: NOTE_ID }),
    });

    expect(response.status).toBe(500);
  });
});
