import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const getNoteMock = vi.fn(async (..._args: unknown[]) => ({
  id: "note-1",
  title: "Test note",
  createdAt: "2026-08-01T00:00:00Z",
  updatedAt: "2026-08-01T00:00:00Z",
  durationSeconds: 60,
  audioUrl: null,
  folderId: null,
  status: "active",
  processingError: null,
  blocks: [],
}));
const markNoteOpenedMock = vi.fn(async (..._args: unknown[]) => ({ alreadyOpened: false }));
const getCurrentUserMock = vi.fn(async (..._args: unknown[]) => ({ id: "user-1", email: "a@b.com" }));
const getUserSettingsMock = vi.fn(async (..._args: unknown[]) => ({
  archiveRetentionDays: 30,
  defaultSummaryMode: "detail",
}));

vi.mock("@/lib/notes/queries", () => ({
  getNote: (...args: unknown[]) => getNoteMock(...args),
  markNoteOpened: (...args: unknown[]) => markNoteOpenedMock(...args),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({})),
  getCurrentUser: (...args: unknown[]) => getCurrentUserMock(...args),
}));
vi.mock("@/lib/settings/queries", () => ({
  getUserSettings: (...args: unknown[]) => getUserSettingsMock(...args),
}));
const noteEditorPageMock = vi.fn((..._args: unknown[]) => null);
vi.mock("@/components/notes/note-editor-page", () => ({
  NoteEditorPage: (...args: unknown[]) => noteEditorPageMock(...args),
}));

import NotePage from "./page";

describe("Note detail page", () => {
  it("marks the note as opened when it loads", async () => {
    await NotePage({
      params: Promise.resolve({ noteId: "note-1" }),
      searchParams: Promise.resolve({}),
    });
    expect(markNoteOpenedMock).toHaveBeenCalledWith(expect.anything(), "note-1");
  });

  it("passes recordMode to NoteEditorPage when ?record=1 is present", async () => {
    render(
      await NotePage({
        params: Promise.resolve({ noteId: "note-1" }),
        searchParams: Promise.resolve({ record: "1" }),
      }),
    );

    expect(noteEditorPageMock).toHaveBeenCalledWith(
      expect.objectContaining({ recordMode: true }),
      undefined,
    );
  });

  it("defaults to the Transcript tab on a first-ever view", async () => {
    markNoteOpenedMock.mockResolvedValueOnce({ alreadyOpened: false });
    render(
      await NotePage({
        params: Promise.resolve({ noteId: "note-1" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(noteEditorPageMock).toHaveBeenCalledWith(
      expect.objectContaining({ defaultTab: "transcript" }),
      undefined,
    );
  });

  it("defaults to the Summary tab on a repeat view", async () => {
    markNoteOpenedMock.mockResolvedValueOnce({ alreadyOpened: true });
    render(
      await NotePage({
        params: Promise.resolve({ noteId: "note-1" }),
        searchParams: Promise.resolve({}),
      }),
    );

    expect(noteEditorPageMock).toHaveBeenCalledWith(
      expect.objectContaining({ defaultTab: "summary" }),
      undefined,
    );
  });
});
