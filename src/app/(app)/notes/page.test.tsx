import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();
const listNotes = vi.fn();
const listFolders = vi.fn();
const listSubjectLabels = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

vi.mock("@/lib/notes/queries", () => ({
  listNotes: (...args: unknown[]) => listNotes(...args),
  listFolders: (...args: unknown[]) => listFolders(...args),
  listSubjectLabels: (...args: unknown[]) => listSubjectLabels(...args),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirect(path),
}));

const galleryPageMock = vi.fn((..._args: unknown[]) => (
  <div data-testid="gallery-page" />
));
vi.mock("@/components/notes/gallery-page", () => ({
  GalleryPage: (...args: unknown[]) => galleryPageMock(...args),
}));

import NotesPage from "./page";

describe("notes page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createServerSupabaseClient.mockResolvedValue({ client: true });
    listNotes.mockResolvedValue([]);
    listFolders.mockResolvedValue([]);
    listSubjectLabels.mockResolvedValue([]);
  });

  it("redirects to sign-in when there is no session", async () => {
    getCurrentUser.mockResolvedValue(null);

    await expect(
      NotesPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("NEXT_REDIRECT:/sign-up");
    expect(redirect).toHaveBeenCalledWith("/sign-up");
    expect(listNotes).not.toHaveBeenCalled();
  });

  it("loads notes/folders/subjects with no filters and renders the gallery", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    const notes = [{ id: "n1" }];
    listNotes.mockResolvedValue(notes);

    render(await NotesPage({ searchParams: Promise.resolve({}) }));

    expect(listNotes).toHaveBeenCalledWith(
      { client: true },
      {
        subjectId: null,
        durationBucket: null,
        recentlyEdited: false,
        unreadOnly: false,
      },
    );
    expect(galleryPageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        initialNotes: notes,
        filters: {
          subjectId: null,
          durationBucket: null,
          recentlyEdited: false,
          unreadOnly: false,
        },
      }),
      undefined,
    );
    expect(screen.getByTestId("gallery-page")).toBeInTheDocument();
  });

  it("parses subject, duration, edited, and unread filters from search params", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    await NotesPage({
      searchParams: Promise.resolve({
        subject: "math",
        duration: "long",
        edited: "1",
        unread: "1",
      }),
    });

    expect(listNotes).toHaveBeenCalledWith(
      { client: true },
      {
        subjectId: "math",
        durationBucket: "long",
        recentlyEdited: true,
        unreadOnly: true,
      },
    );
  });

  it("ignores an invalid duration bucket", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });

    await NotesPage({ searchParams: Promise.resolve({ duration: "eternal" }) });

    expect(listNotes).toHaveBeenCalledWith(
      { client: true },
      expect.objectContaining({ durationBucket: null }),
    );
  });
});
