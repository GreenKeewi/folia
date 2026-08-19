import { describe, expect, it, vi } from "vitest";

const getNoteMock = vi.fn(async (..._args: unknown[]) => ({
  id: "note-1",
  title: "Test note",
  createdAt: "2026-08-01T00:00:00Z",
  updatedAt: "2026-08-01T00:00:00Z",
  durationSeconds: 60,
  audioUrl: null,
  folderId: null,
  blocks: [],
}));
const markNoteOpenedMock = vi.fn(async (..._args: unknown[]) => {});
const getCurrentUserMock = vi.fn(async (..._args: unknown[]) => ({ id: "user-1", email: "a@b.com" }));

vi.mock("@/lib/notes/queries", () => ({
  getNote: (...args: unknown[]) => getNoteMock(...args),
  markNoteOpened: (...args: unknown[]) => markNoteOpenedMock(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({})),
  getCurrentUser: (...args: unknown[]) => getCurrentUserMock(...args),
}));
vi.mock("@/components/notes/note-editor-page", () => ({
  NoteEditorPage: () => null,
}));

import NotePage from "./page";

describe("Note detail page", () => {
  it("marks the note as opened when it loads", async () => {
    await NotePage({ params: Promise.resolve({ noteId: "note-1" }) });
    expect(markNoteOpenedMock).toHaveBeenCalledWith(expect.anything(), "note-1");
  });
});
