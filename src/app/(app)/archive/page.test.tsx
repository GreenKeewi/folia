import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const getCurrentUser = vi.fn();
const createServerSupabaseClient = vi.fn();
const listNotes = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: () => getCurrentUser(),
  createServerSupabaseClient: () => createServerSupabaseClient(),
}));

vi.mock("@/lib/notes/queries", () => ({
  listNotes: (...args: unknown[]) => listNotes(...args),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirect(path),
}));

const archivePageClientMock = vi.fn((..._args: unknown[]) => (
  <div data-testid="archive-page-client" />
));
vi.mock("@/components/notes/archive-page-client", () => ({
  ArchivePageClient: (...args: unknown[]) => archivePageClientMock(...args),
}));

import ArchivePage from "./page";

describe("archive page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to sign-in when there is no session", async () => {
    getCurrentUser.mockResolvedValue(null);

    await expect(ArchivePage()).rejects.toThrow("NEXT_REDIRECT:/sign-up");
    expect(redirect).toHaveBeenCalledWith("/sign-up");
    expect(listNotes).not.toHaveBeenCalled();
  });

  it("loads archived notes and renders the client gallery for a signed-in user", async () => {
    getCurrentUser.mockResolvedValue({ id: "user-1" });
    createServerSupabaseClient.mockResolvedValue({ client: true });
    const notes = [{ id: "note-1", title: "Archived note" }];
    listNotes.mockResolvedValue(notes);

    render(await ArchivePage());

    expect(listNotes).toHaveBeenCalledWith(
      { client: true },
      { status: "archived" },
    );
    expect(archivePageClientMock).toHaveBeenCalledWith(
      expect.objectContaining({ initialNotes: notes }),
      undefined,
    );
    expect(screen.getByTestId("archive-page-client")).toBeInTheDocument();
  });
});
