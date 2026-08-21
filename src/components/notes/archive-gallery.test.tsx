import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { NoteSummary } from "@/lib/notes/queries";
import { ArchiveGallery } from "./archive-gallery";

function note(overrides: Partial<NoteSummary> = {}): NoteSummary {
  return {
    id: "note-1",
    title: "Untitled note",
    snippet: null,
    createdAt: "2026-08-01T00:00:00Z",
    updatedAt: "2026-08-01T00:00:00Z",
    archivedAt: "2026-08-02T00:00:00Z",
    ...overrides,
  } as NoteSummary;
}

describe("ArchiveGallery", () => {
  it("shows an empty state when there are no notes", () => {
    render(
      <ArchiveGallery
        initialNotes={[]}
        restoreNote={vi.fn()}
        deleteNoteForever={vi.fn()}
      />,
    );
    expect(screen.getByText("Nothing archived yet.")).toBeInTheDocument();
  });

  it("shows a singular note count for exactly one note", () => {
    render(
      <ArchiveGallery
        initialNotes={[note()]}
        restoreNote={vi.fn()}
        deleteNoteForever={vi.fn()}
      />,
    );
    expect(screen.getByText("1 archived note")).toBeInTheDocument();
  });

  it("shows a plural note count for multiple notes", () => {
    render(
      <ArchiveGallery
        initialNotes={[note({ id: "1" }), note({ id: "2" })]}
        restoreNote={vi.fn()}
        deleteNoteForever={vi.fn()}
      />,
    );
    expect(screen.getByText("2 archived notes")).toBeInTheDocument();
  });

  it("renders the note title, snippet, and archived date", () => {
    render(
      <ArchiveGallery
        initialNotes={[note({ title: "Lecture 3", snippet: "Derivatives" })]}
        restoreNote={vi.fn()}
        deleteNoteForever={vi.fn()}
      />,
    );
    expect(screen.getByText("Lecture 3")).toBeInTheDocument();
    expect(screen.getByText("Derivatives")).toBeInTheDocument();
    expect(screen.getByText(/^Archived /)).toBeInTheDocument();
  });

  it("removes the note optimistically and calls restoreNote on Restore", async () => {
    const restoreNote = vi.fn().mockResolvedValue(undefined);
    render(
      <ArchiveGallery
        initialNotes={[note({ title: "Lecture 3" })]}
        restoreNote={restoreNote}
        deleteNoteForever={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /restore/i }));

    expect(restoreNote).toHaveBeenCalledWith("note-1");
    await waitFor(() => {
      expect(screen.queryByText("Lecture 3")).not.toBeInTheDocument();
    });
  });

  it("restores the note and shows an error if restoreNote rejects", async () => {
    const restoreNote = vi.fn().mockRejectedValue(new Error("fail"));
    render(
      <ArchiveGallery
        initialNotes={[note({ title: "Lecture 3" })]}
        restoreNote={restoreNote}
        deleteNoteForever={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /restore/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/still here/i);
    });
    expect(screen.getByText("Lecture 3")).toBeInTheDocument();
  });

  it("arms delete-forever, then confirms and calls deleteNoteForever", async () => {
    const deleteNoteForever = vi.fn().mockResolvedValue(undefined);
    render(
      <ArchiveGallery
        initialNotes={[note({ title: "Lecture 3" })]}
        restoreNote={vi.fn()}
        deleteNoteForever={deleteNoteForever}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Delete note Lecture 3 forever" }),
    );
    const confirmButton = screen.getByRole("button", { name: "Confirm" });
    expect(confirmButton).toBeInTheDocument();

    await userEvent.click(confirmButton);

    expect(deleteNoteForever).toHaveBeenCalledWith("note-1");
    await waitFor(() => {
      expect(screen.queryByText("Lecture 3")).not.toBeInTheDocument();
    });
  });

  it("cancels the armed delete state without deleting", async () => {
    const deleteNoteForever = vi.fn();
    render(
      <ArchiveGallery
        initialNotes={[note({ title: "Lecture 3" })]}
        restoreNote={vi.fn()}
        deleteNoteForever={deleteNoteForever}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Delete note Lecture 3 forever" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel delete" }));

    expect(deleteNoteForever).not.toHaveBeenCalled();
    expect(screen.getByText("Lecture 3")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Delete note Lecture 3 forever" }),
    ).toBeInTheDocument();
  });
});
