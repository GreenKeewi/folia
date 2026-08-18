import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotesGallery } from "./gallery";
import type { Folder, NoteSummary } from "@/lib/notes/queries";

const NOTE: NoteSummary = {
  id: "note-1",
  title: "The derivative",
  createdAt: "2026-08-10T12:00:00.000Z",
  durationSeconds: 300,
  folderId: null,
  snippet: "A derivative is the instantaneous rate of change.",
  tags: ["math", "calculus"],
};

const FOLDER: Folder = {
  id: "folder-1",
  name: "Lectures",
  color: null,
  createdAt: "2026-08-01T00:00:00.000Z",
};

describe("NotesGallery", () => {
  it("renders notes with title, snippet, date and tags", () => {
    render(<NotesGallery initialNotes={[NOTE]} folders={[]} />);

    expect(screen.getByText("The derivative")).toBeInTheDocument();
    expect(
      screen.getByText(/instantaneous rate of change/i),
    ).toBeInTheDocument();
    expect(screen.getByText("math")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /the derivative/i })).toHaveAttribute(
      "href",
      "/notes/note-1",
    );
  });

  it("shows a warm empty state when there are no notes", () => {
    render(<NotesGallery initialNotes={[]} folders={[]} />);

    expect(screen.getByText(/no notes yet/i)).toBeInTheDocument();
  });

  it("always has a one-click + New note link to /record", () => {
    render(<NotesGallery initialNotes={[NOTE]} folders={[]} />);

    expect(screen.getByRole("link", { name: /new note/i })).toHaveAttribute(
      "href",
      "/record",
    );
  });

  it("filters by folder when a folder is selected", async () => {
    const user = userEvent.setup();
    const fetchNotes = vi.fn(async () => []);
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[FOLDER]}
        fetchNotes={fetchNotes}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Lectures" }));

    await waitFor(() =>
      expect(fetchNotes).toHaveBeenCalledWith({ folderId: "folder-1", search: "" }),
    );
  });

  it("triggers a search query as the user types", async () => {
    const user = userEvent.setup();
    const fetchNotes = vi.fn(async () => [NOTE]);
    render(
      <NotesGallery initialNotes={[NOTE]} folders={[]} fetchNotes={fetchNotes} />,
    );

    await user.type(screen.getByLabelText(/search notes/i), "tides");

    await waitFor(
      () =>
        expect(fetchNotes).toHaveBeenCalledWith({ folderId: null, search: "tides" }),
      { timeout: 2000 },
    );
  });

  it("shows a no-results message distinct from the first-time empty state", async () => {
    const user = userEvent.setup();
    const fetchNotes = vi.fn(async () => []);
    render(
      <NotesGallery initialNotes={[NOTE]} folders={[]} fetchNotes={fetchNotes} />,
    );

    await user.type(screen.getByLabelText(/search notes/i), "xyz");

    expect(await screen.findByText(/no notes match that search/i)).toBeInTheDocument();
  });

  it("hides the delete affordance entirely when no delete transport is wired", () => {
    render(<NotesGallery initialNotes={[NOTE]} folders={[]} />);

    expect(
      screen.queryByRole("button", { name: /delete note/i }),
    ).not.toBeInTheDocument();
  });

  it("deletes a note after a two-step confirm", async () => {
    const user = userEvent.setup();
    const deleteNote = vi.fn(async () => undefined);
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[]}
        deleteNote={deleteNote}
      />,
    );

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(deleteNote).toHaveBeenCalledWith("note-1"));
    expect(screen.queryByText("The derivative")).not.toBeInTheDocument();
  });

  it("restores the card when the server rejects the delete", async () => {
    const user = userEvent.setup();
    const deleteNote = vi.fn(async () => {
      throw new Error("nope");
    });
    render(
      <NotesGallery
        initialNotes={[NOTE]}
        folders={[]}
        deleteNote={deleteNote}
      />,
    );

    await user.click(screen.getByRole("button", { name: /delete note/i }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText(/delete failed/i)).toBeInTheDocument();
    expect(screen.getByText("The derivative")).toBeInTheDocument();
  });
});
