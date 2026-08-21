import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { NoteSummary } from "@/lib/notes/queries";

const requestUnarchiveNote = vi.fn();
vi.mock("@/lib/notes/client", () => ({
  requestUnarchiveNote: (...args: unknown[]) => requestUnarchiveNote(...args),
}));

import { ArchivePageClient } from "./archive-page-client";

const NOTES: NoteSummary[] = [
  {
    id: "note-1",
    title: "Lecture 3",
    snippet: null,
    createdAt: "2026-08-01T00:00:00Z",
    updatedAt: "2026-08-01T00:00:00Z",
    archivedAt: "2026-08-02T00:00:00Z",
  } as NoteSummary,
];

describe("ArchivePageClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the archive gallery with the provided notes", () => {
    render(<ArchivePageClient initialNotes={NOTES} />);
    expect(screen.getByText("Lecture 3")).toBeInTheDocument();
  });

  it("wires Restore to requestUnarchiveNote", async () => {
    requestUnarchiveNote.mockResolvedValue(undefined);
    render(<ArchivePageClient initialNotes={NOTES} />);

    await userEvent.click(screen.getByRole("button", { name: /restore/i }));

    expect(requestUnarchiveNote).toHaveBeenCalledWith("note-1");
  });

  it("wires delete-forever to DELETE /api/notes/[id] and succeeds on ok response", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });
    render(<ArchivePageClient initialNotes={NOTES} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Delete note Lecture 3 forever" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(fetch).toHaveBeenCalledWith("/api/notes/note-1", { method: "DELETE" });
  });

  it("surfaces the server error message when delete-forever fails", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: false,
      json: async () => ({ error: "Nope" }),
    });
    render(<ArchivePageClient initialNotes={NOTES} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Delete note Lecture 3 forever" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/still here/i);
  });
});
